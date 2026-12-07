import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { Role } from '../common/enums/role.enum';
import { TipoPessoa } from '../common/enums/tipo-pessoa.enum';
import { UserService } from '../users/user.service';
import { CentralService } from './central.service';
import { DestinatarioTarefa1796486500000 } from './destinatario.migration';
import { EntregasService } from './entregas.service';
import { TarefasService } from './tarefas.service';
import { CadastroTransacoes } from '../cadastro/cadastro.transacoes';
import { EmpresasService } from '../cadastro/empresas.service';
import { avisosPadrao, ModeloDto } from './tarefas.dto';
import { ocorrencias } from './calendario';

const mockMail = jest.fn();
const mockPush = jest.fn();
jest.mock('nodemailer', () => ({
  createTransport: () => ({ sendMail: mockMail }),
}));
jest.mock('web-push', () => ({
  sendNotification: (...args: unknown[]) => mockPush(...args),
}));

describe('Tarefas contábeis e chamados via HTTP', () => {
  const env = { ...process.env };
  let pasta: string,
    app: INestApplication,
    db: DataSource,
    api: ReturnType<typeof request>;
  let admin: string,
    cliente: string,
    vizinho: string,
    agenda: TarefasService,
    entregas: EntregasService;
  let agora = '2028-02-26T08:59';
  const url = '/api/tarefas/';
  const pdf = {
    nome: 'exemplo.pdf',
    base64: Buffer.from('%PDF-1.7\n%%EOF').toString('base64'),
  };
  const modelo: ModeloDto = {
    titulo: 'Fechamento mensal',
    descricao: 'Documentos do mês',
    instrucoes: 'Envie o relatório',
    empresas: [1, 2],
    periodicidade: 'Mensal',
    dia: 31,
    mes: 2,
    inicio: '2028-02-01',
    hora: '09:00',
    antecedencia: 3,
    exigencia: 'Ambos',
    arquivos: [pdf],
    avisos: avisosPadrao,
  };
  const get = (path: string, token: string) =>
    api.get(url + path).auth(token, { type: 'bearer' });
  const post = (path: string, token: string, body: object) =>
    api
      .post(url + path)
      .auth(token, { type: 'bearer' })
      .send(body);
  const agir = (id: number, token: string, acao: string, extras = {}) =>
    post('itens/' + id + '/acoes', token, { acao, ...extras });

  beforeAll(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'tarefas-test-'));
    Object.assign(process.env, {
      DATABASE_PATH: join(pasta, 'teste.sqlite'),
      BLOG_MEDIA_PATH: join(pasta, 'media'),
      ADMIN_INITIAL_PASSWORD: 'Admin@123',
      APP_PUBLIC_ORIGIN: 'https://area.example.test',
      APP_TIME_ZONE: 'America/Manaus',
      SMTP_HOST: 'smtp.example.test',
      SMTP_USER: 'teste',
      SMTP_PASS: 'teste',
      CONTACT_FROM: 'avisos@example.test',
      VAPID_PUBLIC_KEY: 'ficticia',
      VAPID_PRIVATE_KEY: 'ficticia',
      VAPID_SUBJECT: 'mailto:teste@example.test',
    });
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    agenda = module.get(TarefasService);
    entregas = module.get(EntregasService);
    agenda.onModuleDestroy();
    entregas.onModuleDestroy();
    jest
      .spyOn(module.get(CentralService), 'agora')
      .mockImplementation(() => agora);
    api = request(app.getHttpServer() as Server);
    db = module.get(DataSource);
    const login = async (email: string, senha: string) =>
      (await api.post('/api/auth/login').send({ email, senha }).expect(201))
        .body.accessToken as string;
    admin = await login('admin@cupuacu.local', 'Admin@123');
    const usuarios: string[] = [];
    for (const id of [1, 2]) {
      const email = 'cliente' + id + '@example.test';
      await module.get(UserService).create({
        tipoPessoa: TipoPessoa.FISICA,
        nome: 'Cliente ' + id,
        email,
        role: Role.USUARIO,
        senha: 'Cliente@12345',
      });
      await db.query(
        "INSERT INTO empresas(id,cnpj,razaoSocial,endereco) VALUES(?,?,?,'{}')",
        [id, String(id).padStart(14, '0'), 'Empresa ' + id],
      );
      await db.query(
        "INSERT INTO usuarios_empresas(empresaId,usuarioId,papel,status) SELECT ?,id,'MEMBRO','ATIVO' FROM users WHERE email=?",
        [id, email],
      );
      usuarios.push(await login(email, 'Cliente@12345'));
    }
    [cliente, vizinho] = usuarios;
  });

  afterAll(async () => {
    await app?.close();
    if (pasta) await rm(pasta, { recursive: true, force: true });
    for (const key of Object.keys(process.env))
      if (!(key in env)) delete process.env[key];
    Object.assign(process.env, env);
    jest.restoreAllMocks();
  });

  it('usa o fuso configurado para a aplicação nas tarefas', () => {
    expect(app.get(CentralService).fuso).toBe('America/Manaus');
  });

  it('prévia semanal e anual respeita o calendário civil', () => {
    expect(
      ocorrencias(
        { ...modelo, periodicidade: 'Anual', dia: 29 },
        '2028-01-01',
        2,
      ).map((o) => o.prazo),
    ).toEqual(['2028-02-29', '2029-02-28']);
    expect(
      ocorrencias(
        { ...modelo, periodicidade: 'Semanal', dia: 1 },
        '2028-02-01',
        2,
      ).map((o) => o.prazo),
    ).toEqual(['2028-02-07', '2028-02-14']);
  });

  it('publica no horário, isola cada ocorrência e preserva o histórico após reprocessamento, complementação e edição do modelo', async () => {
    await api.get(url + 'modelos').expect(401);
    await post('modelos', cliente, modelo).expect(403);
    const {
      body: { id: modeloId },
    } = await post('modelos', admin, modelo).expect(201);
    await agenda.gerar();
    expect((await get('itens?empresa=1', cliente)).body).toHaveLength(0);
    agora = '2028-02-26T09:00';
    const outroWriter = new CadastroTransacoes(db);
    await outroWriter.onModuleInit();
    try {
      const outraInstancia = new TarefasService(
        db,
        outroWriter,
        app.get(EmpresasService),
        app.get(CentralService),
      );
      await Promise.all([agenda.gerar(), outraInstancia.gerar()]);
    } finally {
      await outroWriter.onModuleDestroy();
    }
    await db.query('UPDATE tarefa_modelos SET cursor=? WHERE id=?', [
      modelo.inicio,
      modeloId,
    ]);
    await agenda.gerar();
    const [t]: { id: number }[] = (
      await get('itens?empresa=1', cliente).expect(200)
    ).body;
    expect(t).toMatchObject({
      prazo: '2028-02-29',
      periodicidade: 'Mensal',
      status: 'Pendente de envio',
    });
    const {
      body: { arquivos },
    } = await get('itens/' + t.id, cliente).expect(200);
    await get('itens/' + t.id, vizinho).expect(403);
    await get('itens?empresa=1', vizinho).expect(403);
    await get('itens/' + t.id + '/arquivos/' + arquivos[0].id, vizinho).expect(
      403,
    );
    await get('itens/' + t.id + '/arquivos/' + arquivos[0].id, cliente)
      .expect(200)
      .expect('Content-Type', /pdf/);
    await agir(t.id, cliente, 'Concluir').expect(403);
    await agir(t.id, admin, 'Concluir').expect(409);
    await agir(t.id, cliente, 'Enviar', {
      texto: 'Envio',
      arquivos: [{ ...pdf, base64: 'QUJD' }],
    }).expect(400);
    await agir(t.id, cliente, 'Enviar', {
      texto: 'Primeiro envio',
      arquivos: [pdf],
    }).expect(201);
    expect((await get('itens/' + t.id, cliente)).body.enviado).toBeTruthy();
    const pendencias = () =>
      db.query(
        "SELECT momento FROM tarefa_avisos WHERE item=? AND lembrete=1 AND estado='agendada'",
        [t.id],
      );
    expect(await pendencias()).toHaveLength(0);
    agora = '2028-03-05T10:00';
    await agir(t.id, admin, 'Complementar', {
      texto: 'Falta a página final',
    }).expect(201);
    expect(await pendencias()).toContainEqual({ momento: '2028-03-06T09:00' });
    await agir(t.id, admin, 'Editar', { prazo: '2028-03-15' }).expect(201);
    expect(await pendencias()).toContainEqual({ momento: '2028-03-12T09:00' });
    await agir(t.id, cliente, 'Enviar', {
      texto: 'Envio completo',
      arquivos: [pdf],
    }).expect(201);
    await agir(t.id, admin, 'Concluir').expect(201);
    expect(await pendencias()).toHaveLength(0);
    expect(
      (await get('itens/' + t.id, cliente)).body.historico.map(
        (e: { acao: string }) => e.acao,
      ),
    ).toEqual([
      'Publicar',
      'Enviar',
      'Complementar',
      'Editar',
      'Enviar',
      'Concluir',
    ]);
    await api
      .put(url + 'modelos/' + modeloId)
      .auth(admin, { type: 'bearer' })
      .send({ ...modelo, titulo: 'Próximo fechamento' })
      .expect(200);
    agora = '2028-03-28T09:00';
    await agenda.gerar();
    const { body: itens } = await get('itens?empresa=1', cliente);
    expect(itens).toHaveLength(2);
    expect(itens[0]).toMatchObject({
      titulo: 'Próximo fechamento',
      prazo: '2028-03-31',
      status: 'Pendente de envio',
    });
    expect(
      (await get('itens/' + itens[0].id, cliente)).body.historico,
    ).toHaveLength(1);
    expect((await get('itens?empresa=2', vizinho)).body).toHaveLength(2);
    await api
      .patch(url + 'modelos/' + modeloId)
      .auth(admin, { type: 'bearer' })
      .send({ estado: 'Pausado' })
      .expect(200);
    agora = '2028-04-30T12:00';
    await agenda.gerar();
    expect((await get('itens?empresa=1', cliente)).body).toHaveLength(2);
  });

  it('encaminha respostas públicas ao destinatário, permite leitura e reabertura justificada', async () => {
    const {
      body: { id },
    }: { body: { id: number } } = await post('chamados', cliente, {
      empresa: 1,
      titulo: 'Alteração',
      categoria: 'Fiscal',
      descricao: 'Conferir cadastro',
    }).expect(201);
    await get('itens/' + id, vizinho).expect(403);
    await agir(id, admin, 'Assumir').expect(201);
    await agir(id, admin, 'Priorizar', { prioridade: 'Alta' }).expect(201);
    await agir(id, admin, 'Pedir informações', {
      texto: 'Qual a competência?',
    }).expect(201);
    expect(
      (await get('itens?empresa=1', cliente)).body.find(
        (i: { id: number }) => i.id === id,
      ),
    ).toMatchObject({
      respondida: 1,
      novaResposta: 1,
      status: 'Aguardando cliente',
    });
    await post('itens/' + id + '/leitura', cliente, {}).expect(201);
    expect(
      (await get('avisos', cliente)).body.find(
        (n: { item: number }) => n.item === id,
      ).lida,
    ).toBe(1);
    await agir(id, cliente, 'Adicionar informação', { texto: 'Março' }).expect(
      201,
    );
    await agir(id, admin, 'Resolver', { texto: 'Conferido' }).expect(201);
    await agir(id, cliente, 'Reabrir').expect(400);
    await agir(id, cliente, 'Reabrir', { texto: 'Outra divergência' }).expect(
      201,
    );
    await agir(id, admin, 'Resolver', { texto: 'Corrigido' }).expect(201);
    await agir(id, admin, 'Encerrar').expect(201);
    await agir(id, cliente, 'Reabrir', { texto: 'Teste' }).expect(409);
  });

  it('entrega lembrete no minuto previsto, isola o link autenticado e cancela agendamentos', async () => {
    agora = '2028-05-01T08:59';
    const {
      body: [id],
    }: { body: number[] } = await post('obrigacoes', admin, {
      titulo: 'Aviso de prazo',
      descricao: 'Descrição',
      instrucoes: 'Orientação',
      empresas: [1],
      prazo: '2028-05-02',
      publicar: false,
      exigencia: 'Texto',
      avisos: { ...avisosPadrao, publicacao: false, dias: [1] },
    }).expect(201);
    await get('itens/' + id, cliente).expect(404);
    await agir(id, admin, 'Publicar').expect(201);
    const aviso = async () =>
      (
        await db.query(
          "SELECT estado,token FROM tarefa_avisos WHERE item=? AND canal='email' AND momento='2028-05-01T09:00'",
          [id],
        )
      )[0];
    await entregas.processar();
    expect((await aviso()).estado).toBe('agendada');
    agora = '2028-05-01T09:00';
    await agenda.gerar();
    mockMail.mockRejectedValueOnce(
      new Error('SMTP temporariamente indisponível'),
    );
    await entregas.processar();
    expect((await aviso()).estado).toBe('falhou');
    await db.query('UPDATE tarefa_avisos SET retomar=0 WHERE item=?', [id]);
    await entregas.processar();
    const enviado = await aviso();
    expect(enviado.estado).toBe('enviada');
    expect(mockMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'cliente1@example.test',
        text:
          'Consulte a atualização na sua conta: https://area.example.test/admin/tarefas?aviso=' +
          enviado.token,
      }),
    );
    await get('avisos/' + enviado.token, cliente).expect(200, {
      id,
      empresa: 1,
    });
    await get('avisos/' + enviado.token, vizinho).expect(404);
    await agir(id, admin, 'Cancelar', {
      texto: 'Alteração do calendário',
    }).expect(201);
    expect(
      await db.query(
        "SELECT id FROM tarefa_avisos WHERE item=? AND lembrete=1 AND estado='agendada'",
        [id],
      ),
    ).toHaveLength(0);
  });

  it('inscreve por dispositivo e exclui a inscrição expirada, preservando a central', async () => {
    const anterior = await post('obrigacoes', admin, {
      titulo: 'Revisar guias',
      descricao: 'Revisão',
      instrucoes: 'Conferir guias',
      empresas: [1],
      prazo: '2028-05-20',
      publicar: true,
      exigencia: 'Texto',
    }).expect(201);
    const lembretesPush = () =>
      db.query(
        "SELECT id FROM tarefa_avisos WHERE item=? AND canal='push' AND lembrete=1",
        [anterior.body[0]],
      );
    expect(await lembretesPush()).toHaveLength(0);
    const dispositivo = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/ficticio',
      p256dh: 'a'.repeat(87),
      auth: 'b'.repeat(22),
    };
    await post('dispositivos', cliente, dispositivo).expect(201);
    expect(await lembretesPush()).toHaveLength(4);
    await post('dispositivos', vizinho, {
      ...dispositivo,
      auth: 'c'.repeat(22),
    }).expect(400);
    const segundo = {
      ...dispositivo,
      endpoint: dispositivo.endpoint + '-tablet',
    };
    await post('dispositivos', cliente, segundo).expect(201);
    const {
      body: [id],
    } = await post('obrigacoes', admin, {
      titulo: 'Documento',
      descricao: 'Revisão',
      instrucoes: 'Envie',
      empresas: [1],
      prazo: '2028-05-10',
      publicar: true,
      exigencia: 'Texto',
    }).expect(201);
    mockPush
      .mockResolvedValueOnce({ statusCode: 201 })
      .mockRejectedValueOnce({ statusCode: 503 });
    await entregas.processar();
    await db.query(
      "UPDATE tarefa_avisos SET retomar=0 WHERE item=? AND canal='push'",
      [id],
    );
    mockPush.mockRejectedValueOnce({ statusCode: 410 });
    await entregas.processar();
    expect(mockPush).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: dispositivo.endpoint }),
      expect.stringMatching(/"path":"\/admin\/tarefas\?aviso=[a-f0-9]{48}"/),
      expect.anything(),
    );
    expect(mockPush).toHaveBeenCalledTimes(3);
    const dispositivos: { endpoint: string }[] = await db.query(
      'SELECT endpoint FROM tarefa_dispositivos',
    );
    expect(dispositivos).toHaveLength(1);
    expect(
      await db.query(
        "SELECT estado FROM tarefa_avisos WHERE item=? AND canal='push' AND chave='publicacao'",
        [id],
      ),
    ).toEqual([{ estado: 'enviada' }]);
    await post('dispositivos/revogar', cliente, dispositivos[0]).expect(201);
    expect(
      await db.query('SELECT endpoint FROM tarefa_dispositivos'),
    ).toHaveLength(0);
    expect((await get('avisos', cliente)).body).toContainEqual(
      expect.objectContaining({ item: id, mensagem: 'Nova tarefa' }),
    );
  });

  it('migra tarefas da empresa sem perder os vínculos com histórico, anexos e avisos', async () => {
    await post('obrigacoes', admin, {
      titulo: 'Obrigação anterior à mudança de destinatário',
      descricao: 'Registro da empresa',
      instrucoes: 'Confira o documento',
      empresas: [1],
      prazo: '2028-06-20',
      publicar: true,
      exigencia: 'Texto',
      arquivos: [pdf],
    }).expect(201);
    const runner = db.createQueryRunner();
    const migracao = new DestinatarioTarefa1796486500000();
    await runner.beforeMigration();
    await runner.startTransaction();
    try {
      await migracao.down(runner);
      const consulta = `SELECT i.id,i.empresa,h.id AS evento,f.id AS anexo,n.token
        FROM tarefa_itens i
        JOIN tarefa_eventos h ON h.item=i.id
        JOIN tarefa_anexos f ON f.evento=h.id
        JOIN tarefa_avisos n ON n.item=i.id
        ORDER BY i.id,h.id,f.id,n.id`;
      const antes: unknown[] = await runner.query(consulta);
      expect(antes.length).toBeGreaterThan(0);
      await migracao.up(runner);
      expect(await runner.query(consulta)).toEqual(antes);
      expect(await runner.query('PRAGMA foreign_key_check')).toEqual([]);
      expect(
        await runner.query(
          'SELECT id FROM tarefa_itens WHERE destinatario IS NOT NULL',
        ),
      ).toEqual([]);
    } finally {
      await runner.rollbackTransaction();
      await runner.afterMigration();
      await runner.release();
    }
  });

  it('compartilha a tarefa da empresa e reserva a individual a seu destinatário, mesmo entre colegas', async () => {
    const usuarios: { id: number; email: string }[] = (
      await get('config', admin)
    ).body.usuarios;
    const dono = usuarios.find((u) => u.email === 'cliente1@example.test')?.id;
    const colega = usuarios.find(
      (u) => u.email === 'cliente2@example.test',
    )?.id;
    expect(dono).toBeDefined();
    expect((await get('config', cliente)).body.usuarios).toEqual([]);
    await db.query(
      "INSERT INTO usuarios_empresas(empresaId,usuarioId,papel,status) VALUES(1,?,'MEMBRO','ATIVO')",
      [colega],
    );
    const base = {
      titulo: 'Apuração',
      descricao: 'Teste de destino',
      instrucoes: 'Responder',
      prazo: '2028-06-20',
      publicar: true,
      exigencia: 'Texto',
      arquivos: [pdf],
    };
    await post('obrigacoes', admin, base).expect(400);
    await post('obrigacoes', admin, {
      ...base,
      empresas: [1],
      destinatario: dono,
    }).expect(400);
    await post('obrigacoes', admin, { ...base, destinatario: 999999 }).expect(
      400,
    );
    const {
      body: [compartilhada],
    }: { body: number[] } = await post('obrigacoes', admin, {
      ...base,
      empresas: [1],
    }).expect(201);
    const {
      body: [individual],
    }: { body: number[] } = await post('obrigacoes', admin, {
      ...base,
      destinatario: dono,
    }).expect(201);
    const idsAvisados = (item: number) =>
      db.query(
        "SELECT usuario FROM tarefa_avisos WHERE item=? AND chave='publicacao' AND canal='site' ORDER BY usuario",
        [item],
      );
    expect(await idsAvisados(compartilhada)).toEqual([
      { usuario: dono },
      { usuario: colega },
    ]);
    expect(await idsAvisados(individual)).toEqual([{ usuario: dono }]);
    await agir(compartilhada, vizinho, 'Enviar', {
      texto: 'Pela empresa',
    }).expect(201);
    expect((await get('itens/' + compartilhada, cliente)).body.status).toBe(
      'Enviada para análise',
    );
    expect((await get('itens/pessoais', cliente)).body).toContainEqual(
      expect.objectContaining({ id: individual, empresa: null }),
    );
    expect((await get('itens/pessoais', vizinho)).body).toEqual([]);
    expect((await get('itens?empresa=1', vizinho)).body).not.toContainEqual(
      expect.objectContaining({ id: individual }),
    );
    const detalhe = (await get('itens/' + individual, cliente).expect(200))
      .body;
    await get('itens/' + individual, vizinho).expect(403);
    await get(
      'itens/' + individual + '/arquivos/' + detalhe.arquivos[0].id,
      vizinho,
    ).expect(403);
    await agir(individual, vizinho, 'Enviar', { texto: 'Resposta' }).expect(
      403,
    );
    await agir(individual, admin, 'Enviar', { texto: 'Resposta' }).expect(403);
    await db.query('DELETE FROM usuarios_empresas WHERE usuarioId=?', [dono]);
    await agir(individual, cliente, 'Enviar', {
      texto: 'Resposta individual',
    }).expect(201);
    await agir(individual, admin, 'Complementar', {
      texto: 'Complementar documento',
    }).expect(201);
    expect((await get('avisos', cliente)).body).toContainEqual(
      expect.objectContaining({
        item: individual,
        mensagem: 'Complementação solicitada',
      }),
    );
    expect((await get('avisos', vizinho)).body).not.toContainEqual(
      expect.objectContaining({ item: individual }),
    );
    const [aviso]: { token: string }[] = await db.query(
      "SELECT token FROM tarefa_avisos WHERE item=? AND chave='publicacao' AND canal='email'",
      [individual],
    );
    await entregas.processar();
    expect(mockMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'cliente1@example.test',
        text: expect.stringContaining(aviso.token),
      }),
    );
    await get('avisos/' + aviso.token, cliente).expect(200, {
      id: individual,
      empresa: null,
    });
    await get('avisos/' + aviso.token, vizinho).expect(404);

    const {
      body: { id },
    } = await post('modelos', admin, {
      ...modelo,
      empresas: [],
      destinatario: dono,
      inicio: '2028-06-01',
    }).expect(201);
    agora = '2028-06-30T09:00';
    await agenda.gerar();
    await db.query('UPDATE tarefa_modelos SET cursor=? WHERE id=?', [
      '2028-06-01',
      id,
    ]);
    await agenda.gerar();
    expect(
      await db.query(
        'SELECT empresa,destinatario FROM tarefa_itens WHERE modelo=?',
        [id],
      ),
    ).toEqual([{ empresa: null, destinatario: dono }]);
  });

  it('abre chamado pessoal e restringe o acesso e os avisos à conta solicitante', async () => {
    const {
      body: { id },
    }: { body: { id: number } } = await post('chamados', cliente, {
      empresa: null,
      titulo: 'Dúvida sobre minha conta',
      categoria: 'Outros',
      descricao: 'Preciso de orientação.',
    }).expect(201);

    await get(`itens/${id}`, vizinho).expect(403);
    expect((await get('itens/pessoais', cliente)).body).toContainEqual(
      expect.objectContaining({ id, tipo: 'Chamado', empresa: null }),
    );
    expect((await get('itens/pessoais', vizinho)).body).not.toContainEqual(
      expect.objectContaining({ id }),
    );
    await agir(id, admin, 'Responder', { texto: 'Vamos ajudar.' }).expect(201);
    expect((await get('avisos', cliente)).body).toContainEqual(
      expect.objectContaining({ item: id, mensagem: 'Resposta da equipe' }),
    );
    expect((await get('avisos', vizinho)).body).not.toContainEqual(
      expect.objectContaining({ item: id }),
    );
  });
});
