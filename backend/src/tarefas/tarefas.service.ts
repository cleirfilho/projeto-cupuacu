import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AtorCadastro, EmpresasService } from '../cadastro/empresas.service';
import { CadastroTransacoes } from '../cadastro/cadastro.transacoes';
import {
  AcaoDto,
  ArquivoDto,
  avisosPadrao,
  ChamadoDto,
  ModeloDto,
  TarefaDto,
} from './tarefas.dto';
import { CentralService } from './central.service';
import { deslocar, ocorrencias } from './calendario';

const pendentes = ['Pendente de envio', 'Aguardando complementação'];
const emAtendimento = ['Aberto', 'Em atendimento', 'Aguardando cliente'];
interface ModeloGravado {
  id: number;
  config: string;
  autor: number;
  cursor: string;
  estado: string;
}
interface ItemGravado {
  id: number;
  tipo: string;
  empresa: number | null;
  destinatario: number | null;
  status: string;
  exigencia: string;
  avisos: string;
  prazo: string | null;
  instrucoes: string;
  enviado: string | null;
  prioridade: string;
  responsavel: number | null;
}
export function equipe(ator: AtorCadastro) {
  if (ator.role !== 'ADMIN')
    throw new ForbiddenException('Acesso da equipe contábil.');
}

@Injectable()
export class TarefasService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private processando = false;
  constructor(
    private db: DataSource,
    private tx: CadastroTransacoes,
    private empresas: EmpresasService,
    readonly central: CentralService,
  ) {}
  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      void this.gerar().catch(() =>
        new Logger('Tarefas').error('Falha ao processar agenda.'),
      );
    }, 30000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async gerar() {
    if (this.processando) return;
    this.processando = true;
    try {
      await this.tx.run(async (m) => {
        const agora = this.central.agora();
        const modelos: ModeloGravado[] = await m.query(
          "SELECT * FROM tarefa_modelos WHERE estado='Ativo'",
        );
        for (const modelo of modelos) {
          const cfg: ModeloDto = JSON.parse(modelo.config);
          for (const data of ocorrencias(cfg, modelo.cursor, 32)) {
            if (data.publicacao > agora) break;
            for (const empresa of cfg.destinatario
              ? [null]
              : (cfg.empresas ?? [])) {
              const [ativa] = await m.query(
                cfg.destinatario
                  ? 'SELECT id FROM users WHERE ativo=1 AND id=?'
                  : 'SELECT id FROM empresas WHERE ativa=1 AND id=?',
                [cfg.destinatario ?? empresa],
              );
              if (ativa)
                await this.inserirTarefa(
                  m,
                  modelo.autor,
                  cfg,
                  empresa,
                  data.prazo,
                  true,
                  modelo.id,
                  data.periodo,
                  cfg.periodicidade,
                );
            }
            await m.query('UPDATE tarefa_modelos SET cursor=? WHERE id=?', [
              deslocar(data.prazo, 1),
              modelo.id,
            ]);
          }
        }
        await m.query(
          "UPDATE tarefa_avisos SET estado='enviada' WHERE canal='site' AND estado='agendada' AND momento<=?",
          [agora],
        );
      });
    } finally {
      this.processando = false;
    }
  }
  private async validarDestino(
    m: EntityManager,
    a: AtorCadastro,
    c: TarefaDto | ModeloDto,
  ) {
    equipe(a);
    if (Boolean(c.empresas?.length) === Boolean(c.destinatario))
      throw new BadRequestException(
        'Escolha empresas ou um único usuário destinatário.',
      );
    if (
      c.destinatario &&
      !(
        await m.query('SELECT 1 FROM users WHERE ativo=1 AND id=?', [
          c.destinatario,
        ])
      ).length
    )
      throw new BadRequestException('Escolha um usuário ativo.');
    for (const id of c.empresas ?? []) {
      const { empresa } = await this.empresas.acessar(m, a, id);
      if (!empresa.ativa) throw new BadRequestException('Empresa inativa.');
    }
    if (c.responsavel) await this.validarResponsavel(m, c.responsavel);
  }
  private async validarResponsavel(m: EntityManager, id?: number) {
    const [user] = await m.query(
      "SELECT id FROM users WHERE id=? AND ativo=1 AND role='ADMIN'",
      [id ?? 0],
    );
    if (!user)
      throw new BadRequestException('Escolha um responsável da equipe.');
    return user.id as number;
  }
  private async anexar(
    m: EntityManager,
    arquivos: ArquivoDto[] = [],
    evento: number | null,
    modelo: number | null,
  ) {
    for (const f of arquivos ?? []) {
      const b = Buffer.from(f.base64, 'base64'),
        ext = f.nome.split('.').pop()?.toLowerCase();
      let mime = '';
      if (ext === 'pdf' && b.subarray(0, 5).toString() === '%PDF-')
        mime = 'application/pdf';
      if (
        ext === 'png' &&
        b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      )
        mime = 'image/png';
      if (
        ['jpg', 'jpeg'].includes(ext ?? '') &&
        b.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))
      )
        mime = 'image/jpeg';
      if (
        !mime ||
        b.length > 1048576 ||
        b.toString('base64') !== f.base64 ||
        /[\\/\p{Cc}]/u.test(f.nome)
      )
        throw new BadRequestException('Use PDF, PNG ou JPEG de até 1 MiB.');
      await m.query(
        'INSERT INTO tarefa_anexos(evento,modelo,nome,mime,dados) VALUES(?,?,?,?,?)',
        [evento, modelo, f.nome, mime, b],
      );
    }
  }
  private async id(m: EntityManager): Promise<number> {
    return (await m.query('SELECT last_insert_rowid() AS id'))[0].id;
  }
  private async evento(
    m: EntityManager,
    item: number,
    autor: number,
    acao: string,
    texto: string,
    status: string,
  ) {
    await m.query(
      'INSERT INTO tarefa_eventos(item,autor,acao,texto,status,data) VALUES(?,?,?,?,?,?)',
      [item, autor, acao, texto, status, new Date().toISOString()],
    );
    return this.id(m);
  }
  private async inserirTarefa(
    m: EntityManager,
    autor: number,
    c: TarefaDto | ModeloDto,
    empresa: number | null,
    prazo: string,
    publicar: boolean,
    modelo: number | null = null,
    periodo: string | null = null,
    periodicidade = 'Avulsa',
  ) {
    const status = publicar ? pendentes[0] : 'Rascunho';
    const avisos = JSON.stringify(c.avisos ?? avisosPadrao);
    await m.query(
      `INSERT INTO tarefa_itens(empresa,destinatario,tipo,titulo,descricao,instrucoes,prazo,periodicidade,exigencia,status,responsavel,modelo,periodo,avisos,criado) VALUES(?,?,'Tarefa',?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`,
      [
        empresa,
        c.destinatario ?? null,
        c.titulo,
        c.descricao,
        c.instrucoes,
        prazo,
        periodicidade,
        c.exigencia,
        status,
        c.responsavel ?? null,
        modelo,
        periodo,
        avisos,
        new Date().toISOString(),
      ],
    );
    if (!(await m.query('SELECT changes() AS total'))[0].total) return;
    const id = await this.id(m);
    const evento = await this.evento(
      m,
      id,
      autor,
      publicar ? 'Publicar' : 'Criar',
      c.instrucoes,
      status,
    );
    if (modelo)
      await m.query(
        'INSERT INTO tarefa_anexos(evento,nome,mime,dados) SELECT ?,nome,mime,dados FROM tarefa_anexos WHERE modelo=?',
        [evento, modelo],
      );
    else await this.anexar(m, c.arquivos, evento, null);
    if (publicar) {
      const item = { id, empresa, destinatario: c.destinatario, prazo, avisos };
      if ((c.avisos ?? avisosPadrao).publicacao)
        await this.central.agendar(m, item, 'publicacao', 'Nova tarefa', false);
      await this.central.lembretes(m, item, evento);
    }
    return id;
  }
  criar(a: AtorCadastro, c: TarefaDto) {
    return this.tx.run(async (m) => {
      await this.validarDestino(m, a, c);
      const ids: (number | undefined)[] = [];
      for (const id of c.destinatario ? [null] : (c.empresas ?? []))
        ids.push(await this.inserirTarefa(m, a.id, c, id, c.prazo, c.publicar));
      return ids;
    });
  }
  chamado(a: AtorCadastro, c: ChamadoDto) {
    return this.tx.run(async (m) => {
      const empresa = c.empresa ?? null;
      if (empresa !== null) await this.empresas.acessar(m, a, empresa);
      const destinatario = empresa === null ? a.id : null;
      const avisos = JSON.stringify(avisosPadrao);
      await m.query(
        "INSERT INTO tarefa_itens(empresa,destinatario,tipo,titulo,descricao,status,categoria,avisos,criado) VALUES(?,?,'Chamado',?,?,'Aberto',?,?,?)",
        [
          empresa,
          destinatario,
          c.titulo,
          c.descricao,
          c.categoria,
          avisos,
          new Date().toISOString(),
        ],
      );
      const id = await this.id(m);
      const evento = await this.evento(
        m,
        id,
        a.id,
        'Abrir',
        c.descricao,
        'Aberto',
      );
      await this.anexar(m, c.arquivos, evento, null);
      await this.central.agendar(
        m,
        { id, empresa, destinatario, prazo: '', avisos },
        'abertura',
        'Novo chamado',
        true,
      );
      return { id };
    });
  }
  async listar(a: AtorCadastro, empresa?: number, pessoais = false) {
    if (empresa) await this.empresas.acessar(this.db.manager, a, empresa);
    else if (!pessoais) equipe(a);
    return this.db.query(
      `SELECT i.*,e.razaoSocial AS nomeEmpresa,u.nome AS nomeResponsavel,COALESCE(d.nome,d.razaoSocial,d.email) AS nomeDestinatario,
   EXISTS(SELECT 1 FROM tarefa_eventos h WHERE h.item=i.id AND h.acao IN ('Responder','Pedir informações','Resolver')) AS respondida,
   EXISTS(SELECT 1 FROM tarefa_avisos n WHERE n.item=i.id AND n.usuario=? AND n.canal='site' AND n.lida=0 AND n.mensagem='Resposta da equipe') AS novaResposta
   FROM tarefa_itens i LEFT JOIN empresas e ON e.id=i.empresa LEFT JOIN users u ON u.id=i.responsavel LEFT JOIN users d ON d.id=i.destinatario WHERE (? IS NULL OR i.empresa=?) AND (?=0 OR i.destinatario=?) AND (? OR i.tipo='Chamado' OR EXISTS(SELECT 1 FROM tarefa_eventos h WHERE h.item=i.id AND h.acao='Publicar')) ORDER BY i.id DESC`,
      [
        a.id,
        empresa ?? null,
        empresa ?? null,
        +pessoais,
        a.id,
        +(a.role === 'ADMIN' && !pessoais),
      ],
    );
  }
  private async acessar(m: EntityManager, a: AtorCadastro, id: number) {
    const [item]: ItemGravado[] = await m.query(
      "SELECT i.*,COALESCE(d.nome,d.razaoSocial,d.email) AS nomeDestinatario FROM tarefa_itens i LEFT JOIN users d ON d.id=i.destinatario WHERE i.id=? AND (? OR i.tipo='Chamado' OR EXISTS(SELECT 1 FROM tarefa_eventos h WHERE h.item=i.id AND h.acao='Publicar'))",
      [id, +(a.role === 'ADMIN')],
    );
    if (!item) throw new NotFoundException();
    if (item.empresa !== null) await this.empresas.acessar(m, a, item.empresa);
    else if (item.destinatario !== a.id && a.role !== 'ADMIN')
      throw new ForbiddenException('Registro destinado a outro usuário.');
    return item;
  }
  async detalhe(a: AtorCadastro, id: number) {
    const item = await this.acessar(this.db.manager, a, id);
    const historico = await this.db.query(
      'SELECT h.*,u.nome FROM tarefa_eventos h LEFT JOIN users u ON u.id=h.autor WHERE h.item=? ORDER BY h.id',
      [id],
    );
    const arquivos = await this.db.query(
      'SELECT f.id,f.nome,f.evento FROM tarefa_anexos f JOIN tarefa_eventos h ON h.id=f.evento WHERE h.item=? ORDER BY f.id',
      [id],
    );
    return { ...item, historico, arquivos };
  }
  async ler(a: AtorCadastro, id: number) {
    await this.acessar(this.db.manager, a, id);
    await this.db.query(
      "UPDATE tarefa_avisos SET lida=1 WHERE usuario=? AND item=? AND estado='enviada' AND canal='site'",
      [a.id, id],
    );
  }
  async download(a: AtorCadastro, id: number, arquivo: number) {
    await this.acessar(this.db.manager, a, id);
    const [f]: { dados: Buffer; mime: string; nome: string }[] =
      await this.db.query(
        'SELECT f.* FROM tarefa_anexos f JOIN tarefa_eventos h ON h.id=f.evento WHERE h.item=? AND f.id=?',
        [id, arquivo],
      );
    if (!f) throw new NotFoundException();
    return f;
  }
  agir(a: AtorCadastro, id: number, c: AcaoDto) {
    return this.tx.run(async (m) => {
      const i = await this.acessar(m, a, id),
        tarefa = i.tipo === 'Tarefa';
      const anterior = i.status;
      const prazoAnterior = i.prazo;
      let texto = c.texto?.trim() ?? '';
      const exigirTexto = () => {
        if (!texto)
          throw new BadRequestException('Informe a mensagem ou justificativa.');
      };
      const exigir = (permitidos: string[]) => {
        if (!permitidos.includes(anterior))
          throw new ConflictException('Ação incompatível com o estado atual.');
      };
      const cliente = ['Enviar', 'Adicionar informação', 'Reabrir'].includes(
        c.acao,
      );
      if (!cliente) equipe(a);
      if (tarefa) {
        switch (c.acao) {
          case 'Publicar':
            exigir(['Rascunho']);
            i.status = pendentes[0];
            break;
          case 'Enviar':
            if (i.destinatario && i.destinatario !== a.id)
              throw new ForbiddenException(
                'Somente o destinatário pode enviar esta tarefa.',
              );
            exigir(pendentes);
            if (i.exigencia !== 'Arquivo') exigirTexto();
            if (i.exigencia !== 'Texto' && !c.arquivos?.length)
              throw new BadRequestException('Anexe o documento solicitado.');
            i.status = 'Enviada para análise';
            i.enviado = new Date().toISOString();
            break;
          case 'Complementar':
            exigir(['Enviada para análise']);
            exigirTexto();
            i.status = pendentes[1];
            break;
          case 'Concluir':
            exigir(['Enviada para análise']);
            i.status = 'Concluída';
            break;
          case 'Cancelar':
            exigir([...pendentes, 'Enviada para análise', 'Rascunho']);
            exigirTexto();
            i.status = 'Cancelada';
            break;
          case 'Editar':
            exigir(['Rascunho', ...pendentes, 'Enviada para análise']);
            if (c.responsavel) await this.validarResponsavel(m, c.responsavel);
            texto = [
              texto,
              c.responsavel && c.responsavel !== i.responsavel
                ? 'Responsável: ' + c.responsavel
                : '',
              c.prazo ? 'Prazo: ' + i.prazo + ' → ' + c.prazo : '',
              c.instrucoes ? 'Orientações: ' + c.instrucoes : '',
            ]
              .filter(Boolean)
              .join('\n');
            i.prazo = c.prazo ?? i.prazo;
            i.responsavel = c.responsavel ?? i.responsavel;
            i.instrucoes = c.instrucoes ?? i.instrucoes;
            break;
          default:
            throw new BadRequestException('Ação de tarefa inválida.');
        }
      } else {
        switch (c.acao) {
          case 'Assumir':
          case 'Atribuir':
            exigir(emAtendimento);
            i.responsavel = await this.validarResponsavel(
              m,
              c.acao === 'Assumir' ? a.id : c.responsavel,
            );
            texto = 'Responsável: ' + i.responsavel;
            if (anterior === 'Aberto') i.status = 'Em atendimento';
            break;
          case 'Priorizar':
            exigir(emAtendimento);
            if (!c.prioridade) throw new BadRequestException();
            i.prioridade = c.prioridade;
            texto = i.prioridade;
            break;
          case 'Responder':
          case 'Pedir informações':
          case 'Resolver':
            exigir(emAtendimento);
            exigirTexto();
            i.status =
              c.acao === 'Resolver'
                ? 'Resolvido'
                : c.acao === 'Responder'
                  ? 'Em atendimento'
                  : 'Aguardando cliente';
            break;
          case 'Adicionar informação':
            exigir(emAtendimento);
            exigirTexto();
            i.status = 'Em atendimento';
            break;
          case 'Reabrir':
            exigir(['Resolvido']);
            exigirTexto();
            i.status = 'Aberto';
            break;
          case 'Encerrar':
            exigir(['Resolvido']);
            i.status = 'Encerrado';
            break;
          default:
            throw new BadRequestException('Ação de chamado inválida.');
        }
      }
      await m.query(
        'UPDATE tarefa_itens SET status=?,responsavel=?,prioridade=?,prazo=?,instrucoes=?,enviado=? WHERE id=?',
        [
          i.status,
          i.responsavel,
          i.prioridade,
          i.prazo,
          i.instrucoes,
          i.enviado,
          id,
        ],
      );
      const evento = await this.evento(m, id, a.id, c.acao, texto, i.status);
      await this.anexar(m, c.arquivos, evento, null);
      if (tarefa && (anterior !== i.status || prazoAnterior !== i.prazo)) {
        await m.query(
          "DELETE FROM tarefa_avisos WHERE item=? AND lembrete=1 AND estado<>'enviada'",
          [id],
        );
        if (pendentes.includes(i.status))
          await this.central.lembretes(m, i, evento);
      }
      const mensagens: Record<string, string> = {
        Publicar: 'Nova tarefa',
        Enviar: 'Documentos entregues',
        Complementar: 'Complementação solicitada',
        Concluir: 'Tarefa concluída',
        Cancelar: 'Tarefa cancelada',
        Responder: 'Resposta da equipe',
        'Pedir informações': 'Resposta da equipe',
        Resolver: 'Resposta da equipe',
        'Adicionar informação': 'Resposta do cliente',
        Reabrir: 'Chamado reaberto',
      };
      if (
        mensagens[c.acao] &&
        !(anterior === 'Rascunho' && c.acao === 'Cancelar') &&
        (c.acao !== 'Publicar' || JSON.parse(i.avisos).publicacao)
      )
        await this.central.agendar(
          m,
          i,
          'evento:' + evento,
          mensagens[c.acao],
          cliente,
        );
      return { id, status: i.status };
    });
  }
  async modelos(a: AtorCadastro) {
    equipe(a);
    const modelos: ModeloGravado[] = await this.db.query(
      'SELECT * FROM tarefa_modelos ORDER BY id DESC',
    );
    return modelos.map((m) => ({ ...m, config: JSON.parse(m.config) }));
  }
  salvarModelo(a: AtorCadastro, c: ModeloDto, id?: number) {
    return this.tx.run(async (m) => {
      await this.validarDestino(m, a, c);
      ocorrencias(c, c.inicio, 1);
      const { arquivos, ...config } = c;
      if (id) {
        const [modelo] = await m.query(
          'SELECT estado FROM tarefa_modelos WHERE id=?',
          [id],
        );
        if (!modelo || modelo.estado === 'Arquivado')
          throw new ConflictException('Modelo indisponível.');
        await m.query('UPDATE tarefa_modelos SET config=? WHERE id=?', [
          JSON.stringify(config),
          id,
        ]);
      } else {
        await m.query(
          "INSERT INTO tarefa_modelos(config,estado,cursor,autor) VALUES(?,'Ativo',?,?)",
          [JSON.stringify(config), c.inicio, a.id],
        );
        id = await this.id(m);
      }
      if (arquivos) {
        await m.query('DELETE FROM tarefa_anexos WHERE modelo=?', [id]);
        await this.anexar(m, arquivos, null, id);
      }
      return { id };
    });
  }
  async estado(a: AtorCadastro, id: number, estado: string) {
    equipe(a);
    return this.tx.run(async (m) => {
      const [modelo] = await m.query(
        'SELECT * FROM tarefa_modelos WHERE id=?',
        [id],
      );
      if (!modelo || modelo.estado === 'Arquivado')
        throw new ConflictException('Modelo indisponível.');
      await m.query(
        'UPDATE tarefa_modelos SET estado=?,cursor=MAX(cursor,?) WHERE id=?',
        [estado, this.central.agora().slice(0, 10), id],
      );
    });
  }
}
