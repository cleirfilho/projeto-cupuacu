import { ConfigService } from '@nestjs/config';
import { prepararEnvioEmail } from './envio';

export function prepararEmailDeConta(
  config: ConfigService,
  caminho: string,
  from: string | undefined,
) {
  const enviar = prepararEnvioEmail(config, {
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 8_000,
  });
  const origin =
    config.get<string>('APP_PUBLIC_ORIGIN') ??
    config.get<string>('BLOG_SITE_URL');
  if (!enviar || !from || !origin) {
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
    await enviar({ from, to, subject, text: `${mensagem}\n\n${url.href}` });
  };
}
