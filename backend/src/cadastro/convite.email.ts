import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { prepararEmailDeConta } from '../common/email/email-de-conta';

@Injectable()
export class ConviteEmail {
  private readonly logger = new Logger(ConviteEmail.name);

  constructor(private readonly config: ConfigService) {}

  async enviar(to: string, token: string): Promise<boolean> {
    const enviar = prepararEmailDeConta(
      this.config,
      '/ativar-conta',
      this.config.get<string>('INVITE_FROM') ??
        this.config.get<string>('CONTACT_FROM'),
    );
    if (!enviar) {
      this.logger.warn('Configuração de e-mail de convite incompleta.');
      return false;
    }

    try {
      await enviar(
        to,
        token,
        'Convite para o Kupuaçu',
        'Você recebeu um convite para acessar uma empresa no Kupuaçu. Abra o link para revisar e confirmar o vínculo. O convite expira em 48 horas e só pode ser usado uma vez.',
      );
      return true;
    } catch {
      this.logger.warn(
        'O provedor de e-mail não confirmou o envio do convite.',
      );
      return false;
    }
  }
}
