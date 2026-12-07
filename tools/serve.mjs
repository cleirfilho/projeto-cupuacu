const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT deve ser um número entre 1 e 65535.');
}

process.env.NODE_ENV ??= 'production';
process.env.BLOG_API_ORIGIN = `http://127.0.0.1:${port}`;
if (!process.env.BLOG_SITE_URL && process.env.APP_PUBLIC_ORIGIN) {
  process.env.BLOG_SITE_URL = process.env.APP_PUBLIC_ORIGIN;
}

async function start() {
  const { reqHandler } = await import('../dist/frontend/server/server.mjs');
  const { default: backend } = await import('../dist/backend/application.js');

  const app = await backend.createApplication();
  app.use((req, res, next) => {
    if (/^\/api(?:\/|$)/i.test(req.path)) return next();
    return reqHandler(req, res, next);
  });

  app.enableShutdownHooks();
  await app.listen(port, '0.0.0.0');
}

await start().catch((error) => {
  console.error(error);
  process.exit(1);
});
