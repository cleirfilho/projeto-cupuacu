import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { smtpOptions } from './smtp';

export function prepararEmailDeConta(
  config: ConfigService,
  caminho: string,
  from: string | undefined,
) {
  const smtp = smtpOptions(config);
  const origin =
    config.get<string>('APP_PUBLIC_ORIGIN') ??
    config.get<string>('BLOG_SITE_URL');
  if (!smtp || !from || !origin) {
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
      ...smtp,
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 8_000,
    }).sendMail({ from, to, subject, text: `${mensagem}\n\n${url.href}` });
  };
}
