import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, type NextFunction, type Request, type Response } from 'express';
import { AppModule } from './app.module';

export async function createApplication() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const production = config.get('NODE_ENV') === 'production';
  const publicOrigin = config.get<string>('APP_PUBLIC_ORIGIN');

  app.setGlobalPrefix('api');
  const parseTarefasJson = json({ limit: '5mb' });
  app.use('/api/tarefas', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'private, no-store');
    parseTarefasJson(req, res, next);
  });
  const parseBlogJson = json({ limit: '1mb' });
  app.use(
    '/api/admin/blog',
    (req: Request, res: Response, next: NextFunction) =>
      parseBlogJson(req, res, next),
  );
  const proxyHops = Number(config.get('BLOG_TRUST_PROXY_HOPS', '0'));
  if (Number.isSafeInteger(proxyHops) && proxyHops > 0)
    app.set('trust proxy', proxyHops);

  app.enableCors({
    origin:
      config
        .get<string>('CORS_ORIGINS')
        ?.split(',')
        .map((origin) => origin.trim()) ??
      (production ? (publicOrigin ? [publicOrigin] : false) : true),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  if (
    config.get<string>('SWAGGER_ENABLED', production ? 'false' : 'true') !==
    'false'
  ) {
    const swaggerPath = config.get<string>('SWAGGER_PATH', 'docs');
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Kupuassu API')
      .setDescription('API de gestão para empresa de contabilidade')
      .setVersion('1.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Informe o access token obtido em POST /api/auth/login',
        },
        'access-token',
      )
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);

    SwaggerModule.setup(swaggerPath, app, document, {
      useGlobalPrefix: true,
      jsonDocumentUrl: `${swaggerPath}-json`,
      customSiteTitle: 'Kupuassu API',
      swaggerOptions: {
        persistAuthorization: true,
      },
    });
  }

  return app;
}
