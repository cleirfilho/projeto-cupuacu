import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { Role } from '../common/enums/role.enum';
import { User } from '../users/user.entity';
import {
  AceiteDocumento,
  ConviteEmpresa,
  DocumentoLegal,
  Empresa,
  OrigemAceite,
  PapelEmpresa,
  StatusVinculo,
  TipoDocumento,
  UsuarioEmpresa,
} from './cadastro.entities';
import { ConviteEmail } from './convite.email';

const endereco = {
  cep: '01001-000',
  logradouro: 'Praça da Sé',
  numero: '12',
  bairro: 'Sé',
  cidade: 'São Paulo',
  uf: 'sp',
};
const acesso = { senha: 'Exemplo@2026', confirmarSenha: 'Exemplo@2026' };

function empresa(cnpj: string) {
  return { cnpj, razaoSocial: 'Empresa de teste', endereco };
}

type RespostaCadastro = { usuarioId: number; empresaId: number };
type RespostaConvite = {
  vinculoId: number;
  empresaId: number;
  conviteEnviado: boolean | null;
};

describe('Cadastro, empresas e documentos HTTP', () => {
  let app: INestApplication;
  let server: ReturnType<typeof request>;
  let db: DataSource;
  let pasta: string;
  let admin: string;
  let legado: string;
  let responsavel: string;
  let empresaDoResponsavel: number;
  let outroVinculo: number;
  let outraEmpresa: number;
  let confirmacoes: {
    termosId: number;
    privacidadeId: number;
    aceitouTermos: boolean;
    cientePrivacidade: boolean;
  };
  const enviar = jest
    .fn<Promise<boolean>, [string, string]>()
    .mockResolvedValue(true);
  const env = { ...process.env };

  async function login(email: string) {
    const response = await server
      .post('/api/auth/login')
      .send({ email, senha: acesso.senha })
      .expect(201);
    return (response.body as { accessToken: string }).accessToken;
  }

  async function publicar(
    tipo: TipoDocumento,
    versao: string,
    vigenteDesde: Date,
  ) {
    return db.manager.save(
      db.manager.create(DocumentoLegal, {
        tipo,
        versao,
        vigenteDesde,
        publicado: true,
        conteudo: '## Texto da versão\nConteúdo fictício para os testes.',
      }),
    );
  }

  function novoCadastro(cnpj?: string, email = 'responsavel@example.test') {
    return {
      responsavel: {
        nome: '  Maria da Silva  ',
        email,
        cpf: '529.982.247-25',
        celular: '(11) 99999-8888',
        telefone: '(11) 3333-2323',
        endereco,
      },
      empresa: cnpj ? { cnpj, razaoSocial: ' Empresa de teste ' } : undefined,
      mesmoEndereco: cnpj ? true : undefined,
      ...acesso,
      documentos: confirmacoes,
    };
  }

  beforeAll(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'cupuacu-cadastro-'));
    const database = join(pasta, 'teste.sqlite');
    process.env.DATABASE_PATH = database;
    process.env.BLOG_MEDIA_PATH = join(pasta, 'media');
    process.env.ADMIN_INITIAL_PASSWORD = acesso.senha;

    // Simula uma base anterior que criava users por sincronização.
    const anterior = await new DataSource({
      type: 'sqlite',
      database,
    }).initialize();
    try {
      await anterior.query(`CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT, uuid VARCHAR NOT NULL UNIQUE, tipoPessoa VARCHAR NOT NULL,
        nome VARCHAR, nomeFantasia VARCHAR, razaoSocial VARCHAR, cpf VARCHAR UNIQUE, cnpj VARCHAR UNIQUE,
        email VARCHAR NOT NULL UNIQUE, telefone VARCHAR, celular VARCHAR, senha VARCHAR NOT NULL,
        ativo BOOLEAN NOT NULL DEFAULT 1, role VARCHAR NOT NULL DEFAULT 'USUARIO', ultimoLogin DATETIME,
        criadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, atualizadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await anterior.query(
        'INSERT INTO users (id, uuid, tipoPessoa, nome, email, senha) VALUES (51, ?, ?, ?, ?, ?)',
        [
          'conta-legada-teste',
          'FISICA',
          'Conta Legada',
          ' Antigo@Example.Test ',
          await bcrypt.hash(acesso.senha, 4),
        ],
      );
    } finally {
      await anterior.destroy();
    }

    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConviteEmail)
      .useValue({ enviar })
      .compile();
    app = modulo.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    server = request(app.getHttpServer() as Server);
    db = modulo.get(DataSource);

    const minutas = (await server.get('/api/documentos-legais').expect(200))
      .body as DocumentoLegal[];
    expect(minutas).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tipo: 'TERMOS', publicado: false }),
        expect.objectContaining({ tipo: 'PRIVACIDADE', publicado: false }),
      ]),
    );
    confirmacoes = {
      termosId: minutas[0].id,
      privacidadeId: minutas[1].id,
      aceitouTermos: true,
      cientePrivacidade: true,
    };
    await server
      .post('/api/cadastro')
      .send(novoCadastro('04.252.011/0001-10'))
      .expect(503);
    expect(await db.manager.count(Empresa)).toBe(0);

    const termos = await publicar(
      TipoDocumento.TERMOS,
      '1.0',
      new Date('2025-01-01T00:00:00Z'),
    );
    const politica = await publicar(
      TipoDocumento.PRIVACIDADE,
      '1.0',
      new Date('2025-01-01T00:00:00Z'),
    );
    confirmacoes = {
      ...confirmacoes,
      termosId: termos.id,
      privacidadeId: politica.id,
    };
    admin = await login('admin@cupuacu.local');
    legado = await login('antigo@example.test');

    const cadastrar = await server
      .post('/api/cadastro')
      .send(novoCadastro('12.ABC.345/01DE-35', '   Responsavel@Example.Test  '))
      .expect(201);
    empresaDoResponsavel = (cadastrar.body as RespostaCadastro).empresaId;
    responsavel = await login('responsavel@example.test');

    const vinculo = await server
      .post('/api/admin/cadastros')
      .auth(admin, { type: 'bearer' })
      .send({
        empresa: empresa('04.252.011/0001-10'),
        usuarioId: 51,
        papel: PapelEmpresa.MEMBRO,
      })
      .expect(201);
    outraEmpresa = (vinculo.body as RespostaConvite).empresaId;
    outroVinculo = (vinculo.body as RespostaConvite).vinculoId;
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    if (pasta) await rm(pasta, { recursive: true, force: true });
    process.env = env;
  });

  it('preserva credenciais e dados legados e permite confirmação explícita e idempotente', async () => {
    const conta = await server
      .get('/api/conta')
      .auth(legado, { type: 'bearer' })
      .expect(200);
    expect(conta.body).toEqual({ id: 51, role: Role.USUARIO });
    expect((await db.manager.findOneByOrFail(User, { id: 51 })).email).toBe(
      ' Antigo@Example.Test ',
    );
    expect(await db.manager.countBy(AceiteDocumento, { usuarioId: 51 })).toBe(
      0,
    );
    const confirmar = () =>
      server
        .post('/api/conta/documentos')
        .auth(legado, { type: 'bearer' })
        .send(confirmacoes)
        .expect(204);
    await confirmar();
    await confirmar();
    expect(await db.manager.findBy(AceiteDocumento, { usuarioId: 51 })).toEqual(
      [
        expect.objectContaining({
          acao: 'ACEITE',
          origem: OrigemAceite.CONTA,
          documentoId: confirmacoes.termosId,
        }),
        expect.objectContaining({
          acao: 'CIENCIA',
          origem: OrigemAceite.CONTA,
          documentoId: confirmacoes.privacidadeId,
        }),
      ],
    );
  });

  it('normaliza os dados, guarda o hash e cria o vínculo e os aceites do titular', async () => {
    const usuario = await db.manager.findOneOrFail(User, {
      where: { email: 'responsavel@example.test' },
      select: [
        'id',
        'nome',
        'cpf',
        'celular',
        'telefone',
        'senha',
        'role',
        'avisosWhatsapp',
        'endereco',
      ],
    });
    expect(usuario).toMatchObject({
      nome: 'Maria da Silva',
      cpf: '52998224725',
      celular: '11999998888',
      telefone: '1133332323',
      role: Role.USUARIO,
      avisosWhatsapp: false,
      endereco: { cep: '01001000', uf: 'SP' },
    });
    expect(usuario.senha).not.toBe(acesso.senha);
    expect(await bcrypt.compare(acesso.senha, usuario.senha)).toBe(true);
    expect(
      await db.manager.findOneByOrFail(Empresa, { id: empresaDoResponsavel }),
    ).toMatchObject({
      cnpj: '12ABC34501DE35',
      endereco: usuario.endereco,
    });
    expect(
      await db.manager.findOneByOrFail(UsuarioEmpresa, {
        empresaId: empresaDoResponsavel,
        usuarioId: usuario.id,
      }),
    ).toMatchObject({
      papel: PapelEmpresa.ADMINISTRADOR,
      status: StatusVinculo.ATIVO,
    });
    const aceites = await db.manager.findBy(AceiteDocumento, {
      usuarioId: usuario.id,
    });
    expect(aceites).toEqual([
      expect.objectContaining({
        acao: 'ACEITE',
        origem: OrigemAceite.AUTOCADASTRO,
        documentoId: confirmacoes.termosId,
      }),
      expect.objectContaining({
        acao: 'CIENCIA',
        origem: OrigemAceite.AUTOCADASTRO,
        documentoId: confirmacoes.privacidadeId,
      }),
    ]);
    expect(
      aceites.every(({ registradoEm }) => registradoEm instanceof Date),
    ).toBe(true);
  });

  it('permite o login sem empresa com e-mail acentuado, espaços e maiúsculas', async () => {
    const empresasAntes = await db.manager.count(Empresa);
    const email = 'usuário-sem-empresa@example.test';
    const dados = novoCadastro(undefined, email);
    dados.responsavel.cpf = '123.456.789-09';

    await server
      .post('/api/cadastro')
      .send({ ...dados, empresa: {} })
      .expect(400);
    const resposta = await server.post('/api/cadastro').send(dados).expect(201);
    const { usuarioId } = resposta.body as { usuarioId: number };
    expect(resposta.body).toEqual({ usuarioId, empresaId: null });
    expect(await db.manager.count(Empresa)).toBe(empresasAntes);
    expect(await db.manager.countBy(UsuarioEmpresa, { usuarioId })).toBe(0);
    expect(
      await db.manager.countBy(AceiteDocumento, {
        usuarioId,
        origem: OrigemAceite.AUTOCADASTRO,
      }),
    ).toBe(2);
    const token = await login('  USUÁRIO-SEM-EMPRESA@EXAMPLE.TEST\u00a0');
    const conta = await server
      .get('/api/conta')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(conta.body).toMatchObject({ id: usuarioId, role: Role.USUARIO });
    const empresas = await server
      .get('/api/empresas')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(empresas.body).toEqual([]);
  });

  it('desfaz usuário, empresa e vínculo se falhar ao gravar os aceites', async () => {
    const antes = await db.manager.count(UsuarioEmpresa);
    await db.query(`CREATE TRIGGER falhar_aceite_teste BEFORE INSERT ON aceites_documentos
      WHEN (SELECT email FROM users WHERE id = NEW.usuarioId) = 'rollback@example.test'
      BEGIN SELECT RAISE(ABORT, 'Falha simulada'); END`);
    try {
      const dados = novoCadastro('11.222.333/0001-81', 'rollback@example.test');
      dados.responsavel.cpf = '111.444.777-35';
      await server.post('/api/cadastro').send(dados).expect(500);
      expect(
        await db.manager.existsBy(User, { email: 'rollback@example.test' }),
      ).toBe(false);
      expect(
        await db.manager.existsBy(Empresa, { cnpj: '11222333000181' }),
      ).toBe(false);
      expect(await db.manager.count(UsuarioEmpresa)).toBe(antes);
    } finally {
      await db.query('DROP TRIGGER falhar_aceite_teste');
    }
  });

  it('normaliza comparação com e-mail legado e bloqueia CNPJ existente sem criar vínculo', async () => {
    const dados = novoCadastro('11.222.333/0001-81', 'antigo@example.test');
    dados.responsavel.cpf = '111.444.777-35';
    const duplicado = await server
      .post('/api/cadastro')
      .send(dados)
      .expect(409);
    expect(duplicado.body).toMatchObject({ message: 'E-mail já cadastrado.' });
    expect(await db.manager.existsBy(Empresa, { cnpj: '11222333000181' })).toBe(
      false,
    );
    const cnpj = await server
      .post('/api/cadastro')
      .send(novoCadastro('04.252.011/0001-10', 'sem-acesso@example.test'))
      .expect(409);
    expect(cnpj.body).toMatchObject({
      message: expect.stringContaining('Solicite acesso'),
    });
    expect(
      await db.manager.existsBy(User, { email: 'sem-acesso@example.test' }),
    ).toBe(false);
  });

  it('permite uma única conclusão para autocadastros simultâneos', async () => {
    const dados = {
      ...novoCadastro('11.222.333/0001-81', 'simultaneo@example.test'),
      avisosWhatsapp: true,
    };
    dados.responsavel.cpf = '111.444.777-35';

    const respostas = await Promise.all([
      server.post('/api/cadastro').send(dados),
      server.post('/api/cadastro').send(dados),
    ]);
    expect(respostas.map((resposta) => resposta.status).sort()).toEqual([
      201, 409,
    ]);
    const usuario = await db.manager.findOneOrFail(User, {
      where: { email: dados.responsavel.email },
      select: ['id', 'avisosWhatsapp'],
    });
    expect(usuario.avisosWhatsapp).toBe(true);
    expect(
      await db.manager.countBy(AceiteDocumento, { usuarioId: usuario.id }),
    ).toBe(2);
    expect(
      await db.manager.countBy(UsuarioEmpresa, { usuarioId: usuario.id }),
    ).toBe(1);
  });

  it('bloqueia leitura e escrita cruzadas mesmo com IDs completos', async () => {
    const alvo = '/api/empresas/' + outraEmpresa;
    const propria = '/api/empresas/' + empresaDoResponsavel;
    const auth = { type: 'bearer' as const };
    await server.get(alvo).auth(responsavel, auth).expect(403);
    await server
      .patch(alvo)
      .auth(responsavel, auth)
      .send({ razaoSocial: 'Alteração indevida' })
      .expect(403);
    await server
      .get(alvo + '/vinculos')
      .auth(responsavel, auth)
      .expect(403);
    await server
      .post(alvo + '/convites')
      .auth(responsavel, auth)
      .send({ nome: 'Novo Usuário', email: 'outro@example.test' })
      .expect(403);
    await server
      .patch(propria + '/vinculos/' + outroVinculo)
      .auth(responsavel, auth)
      .send({ papel: PapelEmpresa.ADMINISTRADOR })
      .expect(404);
    await server.get(propria).auth(legado, auth).expect(403);
    await server
      .patch(propria)
      .auth(legado, auth)
      .send({ razaoSocial: 'Bloqueado' })
      .expect(403);
    await server
      .patch(alvo)
      .auth(legado, auth)
      .send({ razaoSocial: 'Bloqueado' })
      .expect(403);
    await server
      .get(alvo + '/vinculos')
      .auth(legado, auth)
      .expect(403);
    await server
      .get('/api/admin/cadastros/usuarios')
      .auth(responsavel, auth)
      .expect(403);
    const resumo = await server.get(alvo).auth(legado, auth).expect(200);
    expect(resumo.body).toMatchObject({
      id: outraEmpresa,
      podeAdministrar: false,
    });
    expect(resumo.body).not.toHaveProperty('endereco');
    const lista = await server
      .get('/api/empresas')
      .auth(responsavel, auth)
      .expect(200);
    expect(lista.body).toEqual([
      expect.objectContaining({ id: empresaDoResponsavel }),
    ]);
    await server
      .patch(propria)
      .auth(responsavel, auth)
      .send({ ativa: false })
      .expect(403);
    await server
      .patch(propria)
      .auth(responsavel, auth)
      .send({ razaoSocial: 'Empresa revisada' })
      .expect(204);
    await server
      .get(propria + '/vinculos')
      .auth(responsavel, auth)
      .expect(200);
  });

  it('cria conta pendente, reenvia após falha e só ativa com senha e confirmações do destinatário', async () => {
    enviar.mockResolvedValueOnce(false);
    const auth = { type: 'bearer' as const };
    const email = 'convidado@example.test';
    const resposta = await server
      .post('/api/admin/cadastros')
      .auth(admin, auth)
      .send({
        usuario: { nome: 'Pessoa Convidada', email },
        empresaId: outraEmpresa,
      })
      .expect(201);
    const { vinculoId } = resposta.body as RespostaConvite;
    expect(resposta.body).toEqual({
      vinculoId,
      empresaId: outraEmpresa,
      conviteEnviado: false,
    });
    const tokenAntigo = enviar.mock.calls.at(-1)?.[1];
    const vinculo = await db.manager.findOneByOrFail(UsuarioEmpresa, {
      id: vinculoId,
    });
    const iniciador = await db.manager.findOneByOrFail(User, {
      email: 'admin@cupuacu.local',
    });
    expect(vinculo).toMatchObject({
      iniciadoPorId: iniciador.id,
      status: StatusVinculo.PENDENTE,
    });
    expect(
      await db.manager.findOneByOrFail(User, { id: vinculo.usuarioId }),
    ).toMatchObject({ ativo: false });
    expect(
      await db.manager.countBy(AceiteDocumento, {
        usuarioId: vinculo.usuarioId,
      }),
    ).toBe(0);
    await server
      .post('/api/auth/login')
      .send({ email, senha: acesso.senha })
      .expect(401);
    await server
      .patch('/api/users/' + vinculo.usuarioId)
      .auth(admin, auth)
      .send({ ativo: true })
      .expect(409);
    const rotaVinculo =
      '/api/empresas/' + outraEmpresa + '/vinculos/' + vinculoId;
    await server
      .patch(rotaVinculo)
      .auth(admin, auth)
      .send({ status: StatusVinculo.ATIVO })
      .expect(409);
    await server
      .post(rotaVinculo + '/convite')
      .auth(admin, auth)
      .send({})
      .expect(201);
    await server
      .post('/api/convites/consultar')
      .send({ token: tokenAntigo })
      .expect(404);
    const token = enviar.mock.calls.at(-1)?.[1];
    expect(token).not.toBe(tokenAntigo);
    expect(
      await db.manager.existsBy(ConviteEmpresa, { tokenHash: token }),
    ).toBe(false);
    const consulta = await server
      .post('/api/convites/consultar')
      .send({ token })
      .expect(200);
    expect(consulta.body).toMatchObject({ definirSenha: true });
    await server
      .post('/api/convites/ativar')
      .send({ token, acesso })
      .expect(400);
    await server
      .post('/api/convites/ativar')
      .send({ token, acesso, documentos: confirmacoes })
      .expect(204);
    await server
      .post('/api/convites/ativar')
      .send({ token, acesso, documentos: confirmacoes })
      .expect(404);
    expect(
      await db.manager.findBy(AceiteDocumento, {
        usuarioId: vinculo.usuarioId,
      }),
    ).toEqual([
      expect.objectContaining({ acao: 'ACEITE', origem: OrigemAceite.CONVITE }),
      expect.objectContaining({
        acao: 'CIENCIA',
        origem: OrigemAceite.CONVITE,
      }),
    ]);
    const usuarioAtivado = await login(email);
    await server
      .get('/api/empresas/' + outraEmpresa)
      .auth(usuarioAtivado, auth)
      .expect(200);
  });

  it.each(['no envio', 'após o envio'])(
    'permite ao administrador definir a senha %s do convite e exige aceite para ativar',
    async (momento) => {
      const auth = { type: 'bearer' as const };
      const email =
        momento === 'no envio'
          ? 'senha-inicial@example.test'
          : 'senha-pendente@example.test';
      const senha = 'Senha inicial de teste';
      const convite = await server
        .post('/api/admin/cadastros')
        .auth(admin, auth)
        .send({
          usuario: { nome: 'Pessoa convidada', email },
          empresaId: outraEmpresa,
          acesso:
            momento === 'no envio' ? { senha, confirmarSenha: senha } : undefined,
        })
        .expect(201);
      const { vinculoId } = convite.body as RespostaConvite;
      const { usuarioId } = await db.manager.findOneByOrFail(UsuarioEmpresa, {
        id: vinculoId,
      });
      if (momento === 'após o envio') {
        await server
          .patch('/api/users/' + usuarioId)
          .auth(admin, auth)
          .send({ senha })
          .expect(200);
      }
      const token = enviar.mock.calls.at(-1)?.[1];
      const tentarEntrar = () =>
        server.post('/api/auth/login').send({ email, senha });
      await tentarEntrar().expect(401);
      await server
        .post('/api/convites/consultar')
        .send({ token })
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            definirSenha: false,
            confirmarDocumentos: true,
          }),
        );
      const ativar = (documentos?: typeof confirmacoes) =>
        server.post('/api/convites/ativar').send({ token, documentos });
      await ativar().expect(400);
      await ativar(confirmacoes).expect(204);
      await tentarEntrar().expect(201);
      expect(await db.manager.countBy(AceiteDocumento, { usuarioId })).toBe(2);
    },
  );

  it('convida um usuário existente para outra empresa sem redefinir credenciais', async () => {
    const auth = { type: 'bearer' as const };
    const rota = '/api/empresas/' + empresaDoResponsavel;
    await server
      .post(rota + '/convites')
      .auth(responsavel, auth)
      .send({ nome: 'Conta Legada', email: 'antigo@example.test' })
      .expect(201);
    const token = enviar.mock.calls.at(-1)?.[1];
    const consulta = await server
      .post('/api/convites/consultar')
      .send({ token })
      .expect(200);
    expect(consulta.body).toMatchObject({ definirSenha: false });
    await server.get(rota).auth(legado, auth).expect(403);
    await server.post('/api/convites/ativar').send({ token }).expect(204);
    const tokenLegado = await login('antigo@example.test');
    await server.get(rota).auth(tokenLegado, auth).expect(200);
    const empresas = await server
      .get('/api/empresas')
      .auth(tokenLegado, auth)
      .expect(200);
    expect(empresas.body).toHaveLength(2);
  });

  it('rejeita versões superadas e mantém disponível o texto publicado anterior', async () => {
    await server
      .post('/api/conta/documentos')
      .auth(legado, { type: 'bearer' })
      .send(confirmacoes)
      .expect(204);
    const proxima = await publicar(
      TipoDocumento.TERMOS,
      '1.1',
      new Date('2025-02-01T00:00:00Z'),
    );
    await publicar(
      TipoDocumento.TERMOS,
      '2.0',
      new Date('2099-01-01T00:00:00Z'),
    );
    const atual = await server.get('/api/documentos-legais/TERMOS').expect(200);
    expect(atual.body).toMatchObject({ id: proxima.id, versao: '1.1' });
    const original = await server
      .get('/api/documentos-legais/TERMOS?versao=1.0')
      .expect(200);
    expect(original.body).toMatchObject({
      id: confirmacoes.termosId,
      versao: '1.0',
    });
    await server.get('/api/documentos-legais/TERMOS?versao=2.0').expect(404);
    await expect(
      db.manager.update(DocumentoLegal, confirmacoes.termosId, {
        conteudo: 'Mudança',
      }),
    ).rejects.toThrow('imutável');
    const cadastro = novoCadastro(
      '12.ABC.345/01DE-35',
      'versao-vencida@example.test',
    );
    const conflito = await server
      .post('/api/cadastro')
      .send(cadastro)
      .expect(409);
    expect(conflito.body).toMatchObject({ code: 'DOCUMENTOS_ATUALIZADOS' });
    const situacao = await server
      .get('/api/conta/documentos')
      .auth(legado, { type: 'bearer' })
      .expect(200);
    expect(situacao.body).toMatchObject({ pendentes: [proxima.id] });
  });

  it('restringe a edição e a publicação dos documentos ao administrador da plataforma', async () => {
    const rota = '/api/admin/documentos-legais/TERMOS';
    const auth = { type: 'bearer' as const };
    await server.get(rota).expect(401);
    await server.get(rota).auth(legado, auth).expect(403);
    await server
      .put(rota)
      .auth(responsavel, auth)
      .send({ conteudo: 'Texto da minuta', revisao: null })
      .expect(403);
    await server
      .post(rota + '/publicar')
      .auth(responsavel, auth)
      .send({ revisao: 'a'.repeat(64), revisado: true })
      .expect(403);
  });

  it('publica o texto com colchetes e conserva as versões anteriores', async () => {
    const rota = '/api/admin/documentos-legais/PRIVACIDADE';
    const rotaPublica = '/api/documentos-legais/PRIVACIDADE';
    const auth = { type: 'bearer' as const };
    const anterior = (await server.get(rotaPublica).expect(200)).body as {
      id: number;
      versao: string;
      conteudo: string;
    };
    const dados = {
      conteudo: '## Controlador\n[RAZÃO SOCIAL]',
      revisao: null,
    };
    const inicial = await server.get(rota).auth(admin, auth).expect(200);
    expect(inicial.body).toMatchObject({
      referencia: { id: anterior.id },
      minuta: null,
    });
    await server
      .put(rota)
      .auth(admin, auth)
      .send({ ...dados, versao: anterior.versao })
      .expect(400);
    const salvar = await server
      .put(rota)
      .auth(admin, auth)
      .send(dados)
      .expect(200);
    const minuta = salvar.body as {
      id: number;
      revisao: string;
      versao: string;
    };
    expect(minuta.versao).toBe('2.0');
    const visivel = await server.get(rotaPublica).expect(200);
    expect(visivel.body).toMatchObject(anterior);
    await server.get(rotaPublica + '?versao=' + minuta.versao).expect(404);
    const texto = '## Controlador\nOperador [RAZÃO SOCIAL] para este teste.';
    const alterada = (
      await server
        .put(rota)
        .auth(admin, auth)
        .send({ ...dados, conteudo: texto, revisao: minuta.revisao })
        .expect(200)
    ).body as { id: number; revisao: string; versao: string };
    expect(alterada).toMatchObject({ id: minuta.id, versao: minuta.versao });
    await server
      .put(rota)
      .auth(admin, auth)
      .send({ ...dados, revisao: minuta.revisao })
      .expect(409);
    await server
      .post(rota + '/publicar')
      .auth(admin, auth)
      .send({ revisao: minuta.revisao, revisado: true })
      .expect(409);
    await server
      .post(rota + '/publicar')
      .auth(admin, auth)
      .send({ revisao: alterada.revisao, revisado: false })
      .expect(400);
    await server
      .post(rota + '/publicar')
      .auth(admin, auth)
      .send({ revisao: alterada.revisao, revisado: true })
      .expect(200);

    const publicada = await server.get(rotaPublica).expect(200);
    expect(publicada.body).toMatchObject({
      id: minuta.id,
      versao: minuta.versao,
      conteudo: texto,
      publicado: true,
    });
    const historico = await server
      .get(rotaPublica + '?versao=' + anterior.versao)
      .expect(200);
    expect(historico.body).toMatchObject(anterior);
    const editor = await server.get(rota).auth(admin, auth).expect(200);
    expect(editor.body).toMatchObject({
      referencia: { id: minuta.id },
      minuta: null,
    });
    const proxima = await server
      .put(rota)
      .auth(admin, auth)
      .send({ conteudo: 'Texto para a próxima publicação.', revisao: null })
      .expect(200);
    expect(proxima.body).toMatchObject({ versao: '3.0', publicado: false });
  });

  it('permite somente ao administrador redefinir a senha de uma conta cadastrada', async () => {
    const auth = { type: 'bearer' as const };
    const email = 'redefinir-admin@example.test';
    const criada = await server
      .post('/api/users')
      .auth(admin, auth)
      .send({
        tipoPessoa: 'FISICA',
        nome: 'Conta de teste',
        email,
        senha: acesso.senha,
      })
      .expect(201);
    const usuario = '/api/users/' + (criada.body as { id: number }).id;
    const senha = 'Nova senha de teste';
    await server.patch(usuario).send({ senha }).expect(401);
    await server
      .patch(usuario)
      .auth(responsavel, auth)
      .send({ senha })
      .expect(403);
    for (const invalida of ['curta', 'á'.repeat(37)]) {
      await server
        .patch(usuario)
        .auth(admin, auth)
        .send({ senha: invalida })
        .expect(400);
    }
    await server
      .patch(usuario)
      .auth(admin, auth)
      .send({ senha })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          nome: 'Conta de teste',
          email,
          ativo: true,
          role: Role.USUARIO,
        });
        expect(body).not.toHaveProperty('senha');
      });
    await server
      .post('/api/auth/login')
      .send({ email, senha: acesso.senha })
      .expect(401);
    await server.post('/api/auth/login').send({ email, senha }).expect(201);
  });

  it('permite ao administrador editar dados pessoais e gerenciar os vínculos de um usuário', async () => {
    const auth = { type: 'bearer' as const };
    const usuario = '/api/users/51';
    const vinculos = '/api/admin/cadastros/usuarios/51/vinculos';
    await server.get(vinculos).expect(401);
    await server.get(vinculos).auth(legado, auth).expect(403);
    await server.get(usuario).auth(legado, auth).expect(403);

    await server
      .patch(usuario)
      .auth(admin, auth)
      .send({ nome: 'Nome revisado', celular: '11999998888', endereco })
      .expect(200);
    const detalhes = await server.get(usuario).auth(admin, auth).expect(200);
    expect(detalhes.body).toMatchObject({
      nome: 'Nome revisado',
      celular: '11999998888',
      endereco: { cep: '01001000', uf: 'SP' },
    });
    expect(detalhes.body).not.toHaveProperty('senha');

    const novo = await server
      .post('/api/admin/cadastros')
      .auth(admin, auth)
      .send({
        usuarioId: 51,
        empresa: empresa('12.345.678/0001-95'),
        papel: PapelEmpresa.MEMBRO,
      })
      .expect(201);
    const { empresaId, vinculoId } = novo.body as RespostaConvite;
    const listar = () => server.get(vinculos).auth(admin, auth).expect(200);
    const ativos = await listar();
    expect(ativos.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: vinculoId,
          empresa: expect.objectContaining({ id: empresaId }),
          papel: PapelEmpresa.MEMBRO,
          status: StatusVinculo.ATIVO,
        }),
      ]),
    );
    expect(ativos.body).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          empresa: expect.objectContaining({ id: empresaDoResponsavel }),
          papel: PapelEmpresa.ADMINISTRADOR,
        }),
      ]),
    );

    const rotaEmpresa = '/api/empresas/' + empresaId;
    const rotaVinculo = rotaEmpresa + '/vinculos/' + vinculoId;
    await server
      .patch(rotaVinculo)
      .auth(admin, auth)
      .send({ papel: PapelEmpresa.ADMINISTRADOR })
      .expect(204);
    await server
      .get(rotaEmpresa)
      .auth(legado, auth)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({ podeAdministrar: true }),
      );
    await server
      .patch(rotaVinculo)
      .auth(admin, auth)
      .send({ status: StatusVinculo.INATIVO })
      .expect(204);
    await server.get(rotaEmpresa).auth(legado, auth).expect(403);
    const removidos = await listar();
    expect(removidos.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: vinculoId,
          status: StatusVinculo.INATIVO,
        }),
      ]),
    );
    await server
      .patch(rotaVinculo)
      .auth(admin, auth)
      .send({ status: StatusVinculo.ATIVO })
      .expect(204);
    await server.get(rotaEmpresa).auth(legado, auth).expect(200);
    await server
      .patch(usuario)
      .auth(admin, auth)
      .send({ role: Role.ADMIN })
      .expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ role: Role.ADMIN }));
  });

  it('preserva contas com aceites e impede que o administrador remova o próprio acesso', async () => {
    const auth = { type: 'bearer' as const };
    const propria = (
      await server.get('/api/conta').auth(admin, auth).expect(200)
    ).body as { id: number };
    const registrada = (
      await server.get('/api/conta').auth(responsavel, auth).expect(200)
    ).body as { id: number };
    await server
      .patch('/api/users/' + propria.id)
      .auth(admin, auth)
      .send({ role: Role.USUARIO })
      .expect(403);
    await server
      .delete('/api/users/' + propria.id)
      .auth(admin, auth)
      .expect(403);
    await server
      .delete('/api/users/' + registrada.id)
      .auth(admin, auth)
      .expect(409);
    await server
      .get('/api/users/' + registrada.id)
      .auth(admin, auth)
      .expect(200);
  });
});
