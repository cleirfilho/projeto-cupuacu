import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

async function comDeploy(exibirManutencao, verificar) {
  const reservation = createServer().listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const { port } = reservation.address();
  await new Promise((resolve) => reservation.close(resolve));

  const directory = await mkdtemp(join(tmpdir(), 'cupuacu-deploy-'));
  const publicOrigin = 'https://homologacao.example.com';
  const password = randomBytes(24).toString('hex');
  const server = spawn(
    process.execPath,
    [fileURLToPath(new URL('./serve.mjs', import.meta.url))],
    {
      cwd: directory,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        exibir_manutencao: exibirManutencao,
        PORT: String(port),
        STORAGE_PATH: join(directory, 'storage'),
        DATABASE_PATH: '',
        BLOG_MEDIA_PATH: '',
        BLOG_SITE_URL: '',
        APP_PUBLIC_ORIGIN: publicOrigin,
        CORS_ORIGINS: undefined,
        SWAGGER_ENABLED: undefined,
        JWT_SECRET: randomBytes(32).toString('hex'),
        JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
        ADMIN_INITIAL_PASSWORD: password,
      },
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );
  const exited = once(server, 'exit');
  const origin = 'http://127.0.0.1:' + port;

  try {
    const deadline = Date.now() + 15_000;
    for (; ;) {
      assert.equal(server.exitCode, null, 'O servidor encerrou ao iniciar');
      const ready = await fetch(origin + '/api/blog/posts', {
        signal: AbortSignal.timeout(1000),
      }).catch(() => null);
      if (ready) {
        assert.equal(ready.status, 200);
        await ready.arrayBuffer();
        break;
      }
      assert.ok(Date.now() < deadline, 'O servidor não iniciou a tempo');
      await delay(100);
    }

    await verificar({ origin, publicOrigin, password, directory });
  } finally {
    server.kill();
    await exited;
    await rm(directory, { recursive: true, force: true });
  }
}

test('serve o Angular e a API NestJS na mesma porta com manutenção desativada', async () => {
  await comDeploy(
    'false',
    async ({ origin, publicOrigin, password, directory }) => {
      const robots = await fetch(origin + '/robots.txt');
      assert.equal(robots.status, 200);
      assert.ok((await robots.text()).includes(publicOrigin + '/sitemap.xml'));

      const blog = await fetch(origin + '/blog', {
        headers: {
          'X-Forwarded-Host': new URL(publicOrigin).hostname,
          'X-Forwarded-Proto': 'https',
        },
      });
      assert.equal(blog.status, 200);
      assert.equal(blog.headers.get('cache-control'), 'no-cache');
      assert.match(await blog.text(), /<app-root/);

      const asset = await fetch(origin + '/blog-share.png');
      assert.equal(asset.headers.get('content-type'), 'image/png');
      await asset.arrayBuffer();

      const sitemap = await fetch(origin + '/sitemap.xml');
      assert.equal(sitemap.status, 200);
      assert.ok((await sitemap.text()).includes(publicOrigin + '/blog</loc>'));

      const missing = await fetch(origin + '/api/nao-existe');
      assert.equal(missing.status, 404);
      assert.equal((await missing.json()).statusCode, 404);

      const apiRoute = origin + '/api/blog/posts';
      const allowed = await fetch(apiRoute, {
        headers: { Origin: publicOrigin },
      });
      assert.equal(
        allowed.headers.get('access-control-allow-origin'),
        publicOrigin,
      );
      await allowed.arrayBuffer();
      const denied = await fetch(apiRoute, {
        headers: { Origin: 'https://outra.example.com' },
      });
      assert.equal(denied.headers.get('access-control-allow-origin'), null);
      await denied.arrayBuffer();
      const docs = await fetch(origin + '/api/docs');
      assert.equal(docs.status, 404);
      await docs.arrayBuffer();

      const login = await fetch(origin + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@cupuacu.local', senha: password }),
      });
      assert.equal(login.status, 201);
      assert.ok((await login.json()).accessToken);

      const database = await stat(
        join(directory, 'storage/database/cupuacu.sqlite'),
      );
      assert.ok(database.isFile());
      const storageResponse = await fetch(
        origin + '/storage/database/cupuacu.sqlite',
      );
      assert.ok(
        storageResponse.status === 404 ||
        storageResponse.headers.get('content-type')?.startsWith('text/html'),
      );
      await storageResponse.arrayBuffer();
    },
  );
});

test('exibe a manutenção nas páginas e mantém a API disponível', async () => {
  await comDeploy('true', async ({ origin }) => {
    for (const path of [
      '/',
      '/login',
      '/admin/tarefas',
      '/blog',
      '/login/index.html',
    ]) {
      const page = await fetch(origin + path);
      assert.equal(page.status, 503, path);
      assert.equal(page.headers.get('cache-control'), 'no-store');
      assert.match(page.headers.get('content-type'), /^text\/html/);
      assert.match(await page.text(), /<h1[^>]*>Site em manutenção<\/h1>/);
    }

    const styles = await fetch(origin + '/assets/manutencao/bootstrap.min.css');
    assert.equal(styles.status, 200);
    assert.match(styles.headers.get('content-type'), /^text\/css/);
    await styles.arrayBuffer();

    const logo = await fetch(origin + '/Images/logos/kupuassu-clara-160.webp');
    assert.equal(logo.status, 200);
    assert.equal(logo.headers.get('content-type'), 'image/webp');
    await logo.arrayBuffer();

    const api = await fetch(origin + '/api/blog/posts');
    assert.equal(api.status, 200);
    await api.json();
  });
});
