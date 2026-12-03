import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { AppModule } from '../app.module';
import { Role } from '../common/enums/role.enum';
import { TipoPessoa } from '../common/enums/tipo-pessoa.enum';
import { UserService } from '../users/user.service';

describe('Tabela comercial e simulador HTTP', () => {
  const tabelaUrl = '/api/admin/tabela-comercial';
  const simuladorUrl = '/api/mensalidades/simular';
  const tabela = {
    simples: 24990,
    lucroPresumido: 37990,
    socioAdicional: 2000,
    funcionario: 4000,
    premium: 10000,
    documentos: [0, 3000, 6000, 10000],
    faturamento: [0, 4000, 8000, 14000],
  };
  const dados = {
    regime: 'lucroPresumido',
    socios: 3,
    funcionarios: 1,
    faixaDocumentos: 1,
    faixaFaturamento: 1,
    plano: 'premium',
    mensalidadeAtual: 40000,
  };

  let app: INestApplication;
  let api: ReturnType<typeof request>;
  let admin: string;
  let cliente: string;
  const databaseAnterior = process.env.DATABASE_PATH;

  beforeAll(async () => {
    process.env.DATABASE_PATH = ':memory:';
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    api = request(app.getHttpServer() as Server);

    const usuarios = modulo.get(UserService);
    const login = async (role: Role) => {
      const email = role.toLowerCase() + '@mensalidades.test';
      const senha = 'Tabela@12345';
      await usuarios.create({
        tipoPessoa: TipoPessoa.FISICA,
        nome: role,
        email,
        role,
        senha,
      });
      const resposta = await api
        .post('/api/auth/login')
        .send({ email, senha })
        .expect(201);
      return resposta.body.accessToken as string;
    };
    admin = await login(Role.ADMIN);
    cliente = await login(Role.USUARIO);
  });

  afterAll(async () => {
    await app?.close();
    if (databaseAnterior === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = databaseAnterior;
  });

  it('restringe o cadastro e a consulta da tabela ao papel ADMIN', async () => {
    await api.get(tabelaUrl).expect(401);
    await api.put(tabelaUrl).send(tabela).expect(401);
    await api.get(tabelaUrl).auth(cliente, { type: 'bearer' }).expect(403);
    await api
      .put(tabelaUrl)
      .auth(cliente, { type: 'bearer' })
      .send(tabela)
      .expect(403);
  });

  it('usa a tabela ativa e aplica alterações aos próximos cálculos públicos', async () => {
    await api
      .get(tabelaUrl)
      .auth(admin, { type: 'bearer' })
      .expect(200, { tabela: null });
    await api.post(simuladorUrl).send(dados).expect(503);

    await api
      .put(tabelaUrl)
      .auth(admin, { type: 'bearer' })
      .send({ ...tabela, documentos: [0, -1] })
      .expect(400);
    await api
      .put(tabelaUrl)
      .auth(admin, { type: 'bearer' })
      .send(tabela)
      .expect(200, tabela);
    await api
      .get(tabelaUrl)
      .auth(admin, { type: 'bearer' })
      .expect(200, { tabela });
    await api
      .post(simuladorUrl)
      .send({ ...dados, faixaFaturamento: 4 })
      .expect(400);
    await api.post(simuladorUrl).send(dados).expect(200, {
      normal: 52990,
      premium: 62990,
      diferenca: -22990,
    });

    const atualizada = { ...tabela, lucroPresumido: 40000, premium: 0 };
    await api
      .put(tabelaUrl)
      .auth(admin, { type: 'bearer' })
      .send(atualizada)
      .expect(200, atualizada);
    await api
      .post(simuladorUrl)
      .send({ ...dados, plano: 'normal', mensalidadeAtual: null })
      .expect(200, {
        normal: 55000,
        premium: 55000,
        diferenca: null,
      });
  });
});
