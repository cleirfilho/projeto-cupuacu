import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { Role } from '../common/enums/role.enum';
import { TipoPessoa } from '../common/enums/tipo-pessoa.enum';
import { UserService } from '../users/user.service';
import { InstagramAccount } from './instagram.entities';
import { InstagramService } from './instagram.service';

const admin = '/api/admin/instagram';
const publicFeed = '/api/public/instagram/feed';
const callback = '/api/instagram/oauth/callback';
const lifetime = 60 * 24 * 3600;

describe('Instagram HTTP e SQLite', () => {
  const env = { ...process.env };
  let app: INestApplication;
  let db: DataSource;
  let folder: string;
  let server: ReturnType<typeof request>;
  let administrator: string;
  let regular: string;
  let failPage = false;
  let removed = false;
  let refreshes = 0;
  let fetchMock: jest.SpiedFunction<typeof fetch>;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'cupuacu-instagram-'));
    Object.assign(process.env, {
      DATABASE_PATH: join(folder, 'test.sqlite'),
      BLOG_MEDIA_PATH: join(folder, 'media'),
      NODE_ENV: 'test',
      ADMIN_INITIAL_PASSWORD: 'Admin@123',
      INSTAGRAM_APP_ID: '123',
      INSTAGRAM_APP_SECRET: 'test-meta-secret',
      INSTAGRAM_REDIRECT_URI: 'http://localhost/api/instagram/oauth/callback',
      INSTAGRAM_TOKEN_KEY: 'aa'.repeat(32),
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
    db = module.get(DataSource);
    server = request(app.getHttpServer() as Server);
    await module.get(UserService).create({
      tipoPessoa: TipoPessoa.FISICA,
      nome: 'Leitor',
      email: 'instagram@example.test',
      role: Role.USUARIO,
      senha: 'Reader@12345',
    });
    const login = async (email: string, senha: string) =>
      (await server.post('/api/auth/login').send({ email, senha }).expect(201))
        .body.accessToken as string;
    administrator = await login('admin@cupuacu.local', 'Admin@123');
    regular = await login('instagram@example.test', 'Reader@12345');
    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockImplementation(async (input, options) => {
        const url = new URL(String(input));
        if (url.hostname === 'api.instagram.com') {
          const body = options?.body as FormData;
          return Response.json({
            data: [{ access_token: 'short-' + body.get('code') }],
          });
        }
        if (url.pathname === '/access_token') {
          return Response.json({
            access_token: url.searchParams
              .get('access_token')
              ?.replace('short-', 'long-'),
            expires_in: lifetime,
          });
        }
        if (url.pathname === '/refresh_access_token') {
          refreshes++;
          return Response.json({
            access_token: url.searchParams.get('access_token') + '-renewed',
            expires_in: lifetime,
          });
        }
        if (url.pathname.endsWith('/me')) {
          const id =
            new Headers(options?.headers)
              .get('authorization')
              ?.split('-')
              .at(-1) ?? '';
          return Response.json({
            data: [{ user_id: id, username: 'perfil' + id }],
          });
        }
        if (url.pathname.endsWith('/media')) {
          const id = url.pathname.split('/').at(-2);
          const media = (suffix: string) => ({
            id: id + suffix,
            caption: '<b>Dica contábil</b>',
            media_type: 'IMAGE',
            media_url: 'https://cdn.example.test/' + id + suffix + '.jpg',
            permalink: 'https://www.instagram.com/p/' + id + suffix,
            timestamp: '2026-10-01T10:00:00Z',
          });
          if (url.searchParams.has('after')) {
            if (failPage)
              return Response.json({ error: { code: 80002 } }, { status: 429 });
            return Response.json({
              data: removed ? [] : [media('b'), media('a')],
            });
          }
          return Response.json({
            data: [media('a')],
            paging: {
              next: 'https://untrusted.example.test/',
              cursors: { after: 'second' },
            },
          });
        }
        throw new Error('Rota Meta inesperada');
      });
  });

  afterAll(async () => {
    fetchMock?.mockRestore();
    await app?.close();
    if (folder) await rm(folder, { recursive: true, force: true });
    for (const key of Object.keys(process.env))
      if (!(key in env)) delete process.env[key];
    Object.assign(process.env, env);
  });

  beforeEach(async () => {
    await db.getRepository(InstagramAccount).clear();
    await db.query('UPDATE instagram_settings SET enabled = 0');
    failPage = false;
    removed = false;
    refreshes = 0;
    fetchMock.mockClear();
  });

  function authenticate(test: request.Test) {
    return test.auth(administrator, { type: 'bearer' });
  }

  async function connect(
    code: string,
    expected = 'connected',
    accountId?: number,
  ) {
    const route = accountId
      ? '/accounts/' + accountId + '/reconnect'
      : '/accounts/connect';
    const begun = await authenticate(server.post(admin + route)).expect(201);
    const authorization = new URL(begun.body.authorization as string);
    const cookie = (begun.headers['set-cookie'] as unknown as string[])[0];
    const state = authorization.searchParams.get('state') ?? '';
    expect(authorization.searchParams.get('scope')).toBe(
      'instagram_business_basic',
    );
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    const query = { state, code };
    await server
      .get(callback)
      .query(query)
      .expect(302)
      .expect('Location', '/admin/instagram?oauth=error');
    await server
      .get(callback)
      .set('Cookie', cookie.split(';')[0])
      .query(query)
      .expect(302)
      .expect('Location', '/admin/instagram?oauth=' + expected);
    await server
      .get(callback)
      .set('Cookie', cookie.split(';')[0])
      .query(query)
      .expect(302)
      .expect('Location', '/admin/instagram?oauth=error');
  }

  it('exige ADMIN nas operações e aplica a migration com o feed desligado', async () => {
    await server.get(admin + '/accounts').expect(401);
    await server
      .post(admin + '/accounts/connect')
      .auth(regular, { type: 'bearer' })
      .expect(403);
    await server
      .patch(admin + '/posts/bulk')
      .auth(regular, { type: 'bearer' })
      .expect(403);
    await server
      .patch(admin + '/settings')
      .auth(regular, { type: 'bearer' })
      .expect(403);
    expect(await db.showMigrations()).toBe(false);
    expect((await server.get(publicFeed).expect(200)).body.items).toEqual([]);
    const swagger = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Instagram').build(),
    );
    expect(swagger.paths[admin + '/posts']?.get?.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'accountId', in: 'query' }),
        expect.objectContaining({ name: 'page', in: 'query' }),
      ]),
    );
    expect(swagger.paths[publicFeed]?.get).toBeDefined();
  });

  it('vincula várias contas, impede replay, protege tokens e reconecta só a conta solicitada', async () => {
    await connect('101');
    await connect('102');
    await connect('101');
    const result = await authenticate(server.get(admin + '/accounts')).expect(
      200,
    );
    expect(result.body).toHaveLength(2);
    expect(result.text).not.toContain('accessToken');
    expect(result.text).not.toContain('long-');
    const id = result.body[0].id as number;
    await connect('102', 'error', id);
    await connect('101', 'connected', id);
    const stored = (await db.query(
      'SELECT accessToken FROM instagram_account',
    )) as { accessToken: string }[];
    expect(stored).toHaveLength(2);
    expect(stored.every((row) => !row.accessToken.includes('long-'))).toBe(
      true,
    );
  });

  it('sincroniza, renova, preserva curadoria, ordena e publica somente contas autorizadas', async () => {
    await connect('101');
    await connect('102');
    const accounts = await db
      .getRepository(InstagramAccount)
      .find({ order: { id: 'ASC' } });
    const [first, second] = accounts;
    await db
      .getRepository(InstagramAccount)
      .update(first.id, { tokenExpiresAt: new Date(Date.now() + 3600_000) });
    await app.get(InstagramService).tick();
    expect(refreshes).toBe(1);
    expect(
      fetchMock.mock.calls.every(
        ([input]) => !String(input).includes('untrusted.example.test'),
      ),
    ).toBe(true);
    await authenticate(server.patch(admin + '/settings'))
      .send({ enabled: true })
      .expect(200);
    expect((await server.get(publicFeed)).body.items).toEqual([]);
    const result = await authenticate(
      server.get(admin + '/posts').query({
        type: 'IMAGE',
        text: 'Dica',
        from: '2026-10-01',
        to: '2026-10-01',
      }),
    ).expect(200);
    expect(result.body.total).toBe(4);
    const firstPosts = (
      result.body.items as { id: number; accountId: number }[]
    ).filter((post) => post.accountId === first.id);
    const secondPosts = (
      result.body.items as { id: number; accountId: number }[]
    ).filter((post) => post.accountId === second.id);
    const ids = [firstPosts[0].id, secondPosts[0].id, secondPosts[1].id];
    await authenticate(server.patch(admin + '/posts/' + ids[0]))
      .send({ showOnWebsite: true })
      .expect(200);
    await authenticate(server.patch(admin + '/posts/bulk'))
      .send({ ids: ids.slice(1), showOnWebsite: true })
      .expect(204);
    await authenticate(server.patch(admin + '/posts/reorder'))
      .send({ ids: [...ids].reverse() })
      .expect(204);
    const feed = await server.get(publicFeed).expect(200);
    expect(feed.body.items.map((post: { id: number }) => post.id)).toEqual(
      [...ids].reverse(),
    );
    expect(feed.text).not.toContain('accessToken');
    expect(feed.text).not.toContain('instagramUserId');

    failPage = true;
    await authenticate(
      server.post(admin + '/accounts/' + second.id + '/sync'),
    ).expect(503);
    expect((await server.get(publicFeed)).body.items).toHaveLength(3);
    failPage = false;
    await authenticate(
      server.post(admin + '/accounts/' + second.id + '/sync'),
    ).expect(503);
    await db
      .getRepository(InstagramAccount)
      .update(second.id, { nextSyncAt: new Date(0) });
    await authenticate(
      server.post(admin + '/accounts/' + second.id + '/sync'),
    ).expect(200);
    expect(
      (await server.get(publicFeed)).body.items.map(
        (post: { id: number }) => post.id,
      ),
    ).toEqual([...ids].reverse());
    expect((await authenticate(server.get(admin + '/posts'))).body.total).toBe(
      4,
    );
    removed = true;
    await authenticate(
      server.post(admin + '/accounts/' + second.id + '/sync'),
    ).expect(200);
    expect((await server.get(publicFeed)).body.items).toHaveLength(2);
    await authenticate(server.patch(admin + '/accounts/' + first.id))
      .send({ isActive: false })
      .expect(200);
    expect((await server.get(publicFeed)).body.items).toHaveLength(1);
    await authenticate(server.delete(admin + '/accounts/' + second.id)).expect(
      204,
    );
    expect((await server.get(publicFeed)).body.items).toEqual([]);
    expect((await authenticate(server.get(admin + '/posts'))).body.total).toBe(
      2,
    );
  });
});
