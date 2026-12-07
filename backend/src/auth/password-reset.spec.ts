import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { Server } from 'node:http';
import request from 'supertest';
import { CreateCadastro1785801600000 } from '../cadastro/cadastro.migration';
import { SenhaConvite1796486900000 } from '../cadastro/senha-convite.migration';
import { TipoPessoa } from '../common/enums/tipo-pessoa.enum';
import { UserService } from '../users/user.service';
import { AuthModule } from './auth.module';

const mockSendMail = jest.fn<Promise<void>, [{ to: string; text: string }]>();
jest.mock('nodemailer', () => ({
  createTransport: () => ({ sendMail: mockSendMail }),
}));

describe('Recuperação de senha por e-mail', () => {
  let app: INestApplication;
  let api: ReturnType<typeof request>;
  const senhaAtual = 'Senha anterior';
  const novaSenha = 'Senha nova';

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [
            () => ({
              SMTP_HOST: 'smtp.example.test',
              SMTP_USER: 'contato@example.test',
              SMTP_PASS: 'senha-de-teste',
              CONTACT_FROM: 'contato@example.test',
              APP_PUBLIC_ORIGIN: 'https://app.example.test',
            }),
          ],
        }),
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          autoLoadEntities: true,
          migrations: [CreateCadastro1785801600000, SenhaConvite1796486900000],
          migrationsRun: true,
        }),
        AuthModule,
      ],
    }).compile();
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
    api = request(app.getHttpServer() as Server);

    const users = modulo.get(UserService);
    for (const email of [
      'ativa@example.test',
      'inativa@example.test',
      'expirado@example.test',
    ]) {
      await users.create({
        tipoPessoa: TipoPessoa.FISICA,
        nome: 'Conta de teste',
        email,
        senha: senhaAtual,
        ativo: email !== 'inativa@example.test',
      });
    }
  });

  beforeEach(() => mockSendMail.mockReset().mockResolvedValue(undefined));

  afterAll(async () => app?.close());

  function pedirLink(email: string) {
    return api.post('/api/auth/forgot-password').send({ email });
  }

  function redefinir(token: string, senha = novaSenha) {
    return api.post('/api/auth/reset-password').send({ token, senha });
  }

  function linkRecebido() {
    return new URL(mockSendMail.mock.calls[0][0].text.split('\n\n')[1]);
  }

  it('devolve a mesma resposta para conta ausente ou inativa sem enviar e-mail', async () => {
    await pedirLink('ausente@example.test').expect(204, '');
    await pedirLink('inativa@example.test').expect(204, '');
    await pedirLink('email inválido').expect(400);
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it('aceita o link apenas uma vez mesmo com pedidos simultâneos e permite entrar com a nova senha', async () => {
    await pedirLink('  Ativa@Example.Test  ').expect(204, '');
    await pedirLink('ativa@example.test').expect(204, '');
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    expect(mockSendMail.mock.calls[0][0].to).toBe('ativa@example.test');
    const link = linkRecebido();
    expect(link.origin + link.pathname).toBe(
      'https://app.example.test/redefinir-senha',
    );
    expect(link.search).toBe('');
    const token = link.hash.slice(1);

    await redefinir(token, 'curta').expect(400);
    await redefinir(token, 'á'.repeat(37)).expect(400);
    const respostas = await Promise.all([redefinir(token), redefinir(token)]);
    expect(respostas.map(({ status }) => status).sort()).toEqual([204, 400]);
    await redefinir(token, 'Outra senha').expect(400);
    await api
      .post('/api/auth/login')
      .send({ email: 'ativa@example.test', senha: senhaAtual })
      .expect(401);
    await api
      .post('/api/auth/login')
      .send({ email: 'ativa@example.test', senha: novaSenha })
      .expect(201);
  });

  it('rejeita o link após 30 minutos', async () => {
    await pedirLink('expirado@example.test').expect(204);
    const token = linkRecebido().hash.slice(1);
    const relogio = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.now() + 30 * 60_000);
    try {
      await redefinir(token).expect(400);
    } finally {
      relogio.mockRestore();
    }
  });
});
