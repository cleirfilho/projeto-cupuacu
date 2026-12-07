import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { AvisosDto } from './tarefas.dto';
import { deslocar, horaLocal } from './calendario';
type ItemAviso = {
  id: number;
  empresa: number | null;
  destinatario?: number | null;
  prazo: string | null;
  avisos: string;
};
@Injectable()
export class CentralService {
  readonly fuso: string;
  constructor(
    private db: DataSource,
    config: ConfigService,
  ) {
    this.fuso = config.get<string>('APP_TIME_ZONE', 'America/Sao_Paulo');
    horaLocal(new Date(), this.fuso);
  }
  agora() {
    return horaLocal(new Date(), this.fuso);
  }
  async agendar(
    m: EntityManager,
    item: ItemAviso,
    chave: string,
    mensagem: string,
    equipe: boolean,
    momento = this.agora(),
    lembrete = false,
  ) {
    const cfg: AvisosDto = JSON.parse(item.avisos);
    const canais = ['site'];
    if (cfg.email) canais.push('email');
    if (cfg.push) canais.push('push');
    const destinatarios: { id: number }[] = await m.query(
      equipe
        ? "SELECT id FROM users WHERE ativo=1 AND role='ADMIN'"
        : item.destinatario
          ? 'SELECT id FROM users WHERE id=? AND ativo=1'
          : `SELECT v.usuarioId AS id FROM usuarios_empresas v JOIN users u ON u.id=v.usuarioId JOIN empresas e ON e.id=v.empresaId WHERE v.empresaId=? AND v.status='ATIVO' AND e.ativa=1 AND u.ativo=1`,
      equipe ? [] : [item.destinatario ?? item.empresa],
    );
    for (const { id } of destinatarios)
      for (const canal of canais) {
        if (
          canal === 'push' &&
          !(
            await m.query(
              'SELECT 1 FROM tarefa_dispositivos WHERE usuario=? LIMIT 1',
              [id],
            )
          ).length
        )
          continue;
        const estado =
          canal === 'site' && momento <= this.agora() ? 'enviada' : 'agendada';
        await m.query(
          `INSERT INTO tarefa_avisos(item,usuario,chave,mensagem,canal,momento,estado,lembrete) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(item,usuario,chave,canal) DO NOTHING`,
          [item.id, id, chave, mensagem, canal, momento, estado, +lembrete],
        );
      }
  }
  async lembretes(m: EntityManager, item: ItemAviso, evento: number) {
    if (!item.prazo) return;
    const cfg: AvisosDto = JSON.parse(item.avisos);
    const agora = this.agora();
    const hoje = agora.slice(0, 10);
    let baseAtraso = item.prazo;
    if (deslocar(baseAtraso, cfg.intervalo) + 'T' + cfg.hora < agora) {
      baseAtraso = deslocar(
        hoje,
        (hoje + 'T' + cfg.hora < agora ? 1 : 0) - cfg.intervalo,
      );
    }
    for (const delta of [
      ...cfg.dias.map((d) => -d),
      ...Array.from(
        { length: cfg.repeticoes },
        (_, i) => (i + 1) * cfg.intervalo,
      ),
    ]) {
      const momento =
        deslocar(delta > 0 ? baseAtraso : item.prazo, delta) + 'T' + cfg.hora;
      if (momento < agora) continue;
      await this.agendar(
        m,
        item,
        'prazo:' + evento + ':' + delta,
        delta > 0 ? 'Tarefa atrasada' : 'Lembrete de vencimento',
        false,
        momento,
        true,
      );
    }
  }
  async central(usuario: number) {
    return this.db.query(
      `SELECT n.id,n.item,i.empresa,n.mensagem,n.momento,n.lida FROM tarefa_avisos n JOIN tarefa_itens i ON i.id=n.item JOIN users u ON u.id=n.usuario WHERE n.usuario=? AND n.canal='site' AND n.estado='enviada' AND u.ativo=1 AND (u.role='ADMIN' OR i.destinatario=u.id OR EXISTS(SELECT 1 FROM usuarios_empresas v JOIN empresas e ON e.id=v.empresaId WHERE v.usuarioId=u.id AND v.empresaId=i.empresa AND v.status='ATIVO' AND e.ativa=1)) ORDER BY n.lida,n.momento DESC,n.id DESC`,
      [usuario],
    );
  }
}
