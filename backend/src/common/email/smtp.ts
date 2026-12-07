import type { ConfigService } from '@nestjs/config';

export function smtpOptions(config: ConfigService) {
  const host = config.get<string>('SMTP_HOST');
  const user = config.get<string>('SMTP_USER');
  const pass = config.get<string>('SMTP_PASS');
  const port = Number(config.get('SMTP_PORT', '587'));
  if (
    !host ||
    !user ||
    !pass ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    return null;
  }

  return {
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass },
  };
}
