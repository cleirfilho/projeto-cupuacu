import type { ConfigService } from '@nestjs/config';

export const developmentJwtSecrets = {
  JWT_SECRET: 'cupuacu-dev-access-secret',
  JWT_REFRESH_SECRET: 'cupuacu-dev-refresh-secret',
} as const;

export function validateEnvironment(config: ConfigService) {
  const port = Number(config.get<string>('PORT', '3000'));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT deve ser um número entre 1 e 65535.');
  }

  if (config.get('NODE_ENV') !== 'production') return;

  const examples = new Set([
    ...Object.values(developmentJwtSecrets),
    'change-me',
    'change-me-too',
  ]);
  const access = config.get<string>('JWT_SECRET')?.trim();
  const refresh = config.get<string>('JWT_REFRESH_SECRET')?.trim();
  if (!access || examples.has(access)) {
    throw new Error('Defina um JWT_SECRET próprio para o ambiente.');
  }
  if (!refresh || examples.has(refresh) || refresh === access) {
    throw new Error(
      'Defina um JWT_REFRESH_SECRET próprio e distinto de JWT_SECRET.',
    );
  }
}
