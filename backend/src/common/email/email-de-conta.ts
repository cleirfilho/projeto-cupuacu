import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';

export function prepararEmailDeConta(
  config: ConfigService,
  caminho: string,
  from: string | undefined,
) {
  const host = config.get<string>('SMTP_HOST');
  const user = config.get<string>('SMTP_USER');
  const pass = config.get<string>('SMTP_PASS');
  const port = Number(config.get('SMTP_PORT', '587'));
  const origin =
    config.get<string>('APP_PUBLIC_ORIGIN') ??
    config.get<string>('BLOG_SITE_URL');
  if (
    !host ||
    !user ||
    !pass ||
    !from ||
    !origin ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    return null;
  }

  const url = URL.parse(caminho, origin);
  if (
    !url ||
    url.username ||
    url.password ||
    (url.protocol !== 'https:' &&
      !(
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      ))
  ) {
    return null;
  }

  return async (
    to: string,
    token: string,
    subject: string,
    mensagem: string,
  ) => {
    url.hash = token;
    return createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user, pass },
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 8_000,
    }).sendMail({ from, to, subject, text: `${mensagem}\n\n${url.href}` });
  };
}
