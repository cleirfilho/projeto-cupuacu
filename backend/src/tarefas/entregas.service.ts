import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { createTransport } from 'nodemailer';
import * as push from 'web-push';
import { CadastroTransacoes } from '../cadastro/cadastro.transacoes';
import { AtorCadastro } from '../cadastro/empresas.service';
import { CentralService } from './central.service';
import { DispositivoDto } from './tarefas.dto';
import { TarefasService } from './tarefas.service';

@Injectable()
export class EntregasService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer?: NodeJS.Timeout;
  private emExecucao = false;
  constructor(
    private db: DataSource,
    private tx: CadastroTransacoes,
    private central: CentralService,
    private tarefas: TarefasService,
    private cfg: ConfigService,
  ) {}
  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      void this.processar().catch(() =>
        new Logger('Notificações').error('Falha ao processar fila.'),
      );
    }, 30000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  chave() {
    return this.cfg.get<string>('VAPID_PRIVATE_KEY')?.trim() &&
      this.cfg.get<string>('VAPID_SUBJECT')?.trim()
      ? this.cfg.get<string>('VAPID_PUBLIC_KEY', '').trim()
      : '';
  }
  async destino(a: AtorCadastro, token: string) {
    const [n]: { item: number }[] = await this.db.query(
      'SELECT item FROM tarefa_avisos WHERE usuario=? AND token=?',
      [a.id, token],
    );
    if (!n) throw new NotFoundException();
    const item = await this.tarefas.detalhe(a, n.item);
    return { id: item.id, empresa: item.empresa };
  }
  async dispositivo(usuario: number, d: DispositivoDto, remover = false) {
    if (remover) {
      await this.db.query(
        'DELETE FROM tarefa_dispositivos WHERE usuario=? AND endpoint=?',
        [usuario, d.endpoint],
      );
      return;
    }
    let url: URL;
    try {
      url = new URL(d.endpoint);
    } catch {
      throw new BadRequestException('Endpoint inválido.');
    }
    if (
      !this.chave() ||
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      !/^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/.test(
        url.hostname,
      ) ||
      !d.auth ||
      !d.p256dh
    )
      throw new BadRequestException('Inscrição push indisponível.');
    await this.tx.run(async (m) => {
      await m.query(
        'INSERT INTO tarefa_dispositivos(endpoint,usuario,inscricao) VALUES(?,?,?) ON CONFLICT(endpoint) DO UPDATE SET usuario=excluded.usuario,inscricao=excluded.inscricao WHERE tarefa_dispositivos.usuario=excluded.usuario OR tarefa_dispositivos.inscricao=excluded.inscricao',
        [
          d.endpoint,
          usuario,
          JSON.stringify({
            endpoint: d.endpoint,
            keys: { auth: d.auth, p256dh: d.p256dh },
          }),
        ],
      );
      const [row]: { total: number }[] = await m.query(
        'SELECT changes() AS total',
      );
      if (!row.total)
        throw new BadRequestException('Inscrição push indisponível.');
      await m.query(
        `INSERT INTO tarefa_avisos(item,usuario,chave,mensagem,canal,momento,lembrete)
         SELECT n.item,n.usuario,n.chave,n.mensagem,'push',n.momento,1
         FROM tarefa_avisos n JOIN tarefa_itens i ON i.id=n.item
         WHERE n.usuario=? AND n.canal='site' AND n.lembrete=1 AND n.estado='agendada'
           AND n.momento>=? AND json_extract(i.avisos,'$.push')=1
         ON CONFLICT(item,usuario,chave,canal) DO NOTHING`,
        [usuario, this.central.agora()],
      );
    });
  }
  async processar() {
    if (this.emExecucao) return;
    this.emExecucao = true;
    try {
      for (let n = 0; n < 40; n++) {
        const aviso = await this.tx.run(async (m) => {
          const [row] = await m.query(
            `SELECT n.*,u.email,u.role FROM tarefa_avisos n JOIN users u ON u.id=n.usuario JOIN tarefa_itens i ON i.id=n.item WHERE n.canal<>'site' AND n.estado IN ('agendada','falhou') AND n.tentativas<5 AND n.retomar<=? AND n.momento<=? AND u.ativo=1 AND (u.role='ADMIN' OR i.destinatario=u.id OR EXISTS (SELECT 1 FROM usuarios_empresas v JOIN empresas e ON e.id=v.empresaId WHERE e.ativa=1 AND v.usuarioId=u.id AND v.empresaId=i.empresa AND v.status='ATIVO')) ORDER BY n.momento,n.id LIMIT 1`,
            [Date.now(), this.central.agora()],
          );
          if (row)
            await m.query(
              'UPDATE tarefa_avisos SET retomar=?,tentativas=tentativas+1 WHERE id=?',
              [Date.now() + 300000, row.id],
            );
          return row;
        });
        if (!aviso) break;
        try {
          const caminho = '/admin/tarefas?aviso=' + aviso.token;
          if (aviso.canal === 'email') {
            const origem = new URL(
              this.cfg.getOrThrow<string>('APP_PUBLIC_ORIGIN'),
            );
            if (
              origem.protocol !== 'https:' &&
              !['localhost', '127.0.0.1'].includes(origem.hostname)
            )
              throw new Error('Origem insegura');
            const port = Number(this.cfg.get('SMTP_PORT', 587));
            await createTransport({
              host: this.cfg.getOrThrow<string>('SMTP_HOST'),
              port,
              secure: port === 465,
              requireTLS: port !== 465,
              connectionTimeout: 10000,
              socketTimeout: 15000,
              auth: {
                user: this.cfg.getOrThrow('SMTP_USER'),
                pass: this.cfg.getOrThrow('SMTP_PASS'),
              },
            }).sendMail({
              from: this.cfg.getOrThrow('CONTACT_FROM'),
              to: aviso.email,
              subject: 'Atualização na Área do Cliente',
              text:
                'Consulte a atualização na sua conta: ' +
                new URL(caminho, origem).href,
            });
          } else {
            const dispositivos: { inscricao: string; endpoint: string }[] =
              await this.db.query(
                'SELECT d.inscricao,d.endpoint FROM tarefa_dispositivos d WHERE d.usuario=? AND NOT EXISTS(SELECT 1 FROM tarefa_push_entregues p WHERE p.aviso=? AND p.endpoint=d.endpoint)',
                [aviso.usuario, aviso.id],
              );
            for (const d of dispositivos) {
              try {
                await push.sendNotification(
                  JSON.parse(d.inscricao) as push.PushSubscription,
                  JSON.stringify({ path: caminho }),
                  {
                    timeout: 10000,
                    vapidDetails: {
                      subject: this.cfg.getOrThrow('VAPID_SUBJECT'),
                      publicKey: this.chave(),
                      privateKey: this.cfg.getOrThrow('VAPID_PRIVATE_KEY'),
                    },
                  },
                );
                await this.db.query(
                  'INSERT OR IGNORE INTO tarefa_push_entregues(aviso,endpoint) SELECT n.id,d.endpoint FROM tarefa_avisos n,tarefa_dispositivos d WHERE n.id=? AND d.endpoint=? AND d.usuario=n.usuario',
                  [aviso.id, d.endpoint],
                );
              } catch (e) {
                if (
                  [404, 410].includes((e as { statusCode: number }).statusCode)
                )
                  await this.db.query(
                    'DELETE FROM tarefa_dispositivos WHERE endpoint=? AND usuario=?',
                    [d.endpoint, aviso.usuario],
                  );
                else throw e;
              }
            }
            if (
              !(
                await this.db.query(
                  'SELECT 1 FROM tarefa_push_entregues WHERE aviso=? LIMIT 1',
                  [aviso.id],
                )
              ).length
            ) {
              await this.db.query(
                "UPDATE tarefa_avisos SET estado='falhou',tentativas=5 WHERE id=?",
                [aviso.id],
              );
              continue;
            }
          }
          await this.db.query(
            "UPDATE tarefa_avisos SET estado='enviada' WHERE id=?",
            [aviso.id],
          );
        } catch {
          await this.db.query(
            "UPDATE tarefa_avisos SET estado='falhou',retomar=? WHERE id=?",
            [Date.now() + 60000 * 2 ** aviso.tentativas, aviso.id],
          );
        }
      }
    } finally {
      this.emExecucao = false;
    }
  }
}
