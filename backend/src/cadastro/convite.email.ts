import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';

@Injectable()
export class ConviteEmail {
  private readonly logger = new Logger(ConviteEmail.name);

  constructor(private readonly config: ConfigService) {}

  async enviar(to: string, token: string): Promise<boolean> {
    const host = this.config.get<string>('SMTP_HOST');
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');
    const port = Number(this.config.get('SMTP_PORT', '587'));
    const from =
      this.config.get<string>('INVITE_FROM') ??
      this.config.get<string>('CONTACT_FROM');
    const origin =
      this.config.get<string>('APP_PUBLIC_ORIGIN') ??
      this.config.get<string>('BLOG_SITE_URL');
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
      this.logger.warn('Configuração de e-mail de convite incompleta.');
      return false;
    }

    try {
      const url = new URL('/ativar-conta', origin);
      if (!['https:', 'http:'].includes(url.protocol)) return false;
      if (
        url.protocol === 'http:' &&
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      )
        return false;
      url.hash = token;
      await createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: port !== 465,
        auth: { user, pass },
        connectionTimeout: 5_000,
        greetingTimeout: 5_000,
        socketTimeout: 8_000,
      }).sendMail({
        from,
        to,
        subject: 'Convite para o Kupuaçu',
        text: `Você recebeu um convite para acessar uma empresa no Kupuaçu. Abra o link para revisar e confirmar o vínculo. O convite expira em 48 horas e só pode ser usado uma vez.\n\n${url.href}`,
      });
      return true;
    } catch {
      this.logger.warn('O provedor SMTP não confirmou o envio do convite.');
      return false;
    }
  }
}
