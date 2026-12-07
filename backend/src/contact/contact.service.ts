import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { prepararEnvioEmail } from '../common/email/envio';
import { ContactDto } from './contact.dto';

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);

  constructor(private readonly config: ConfigService) {}

  async send(contact: ContactDto): Promise<void> {
    const enviar = prepararEnvioEmail(this.config, {
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    const from = this.config.get<string>('CONTACT_FROM');
    const to = this.config.get<string>('CONTACT_TO');

    if (!enviar || !from || !to) {
      this.logger.error(
        'Configuração de e-mail do contato incompleta ou inválida.',
      );
      throw new ServiceUnavailableException('Envio de contato indisponível.');
    }

    try {
      await enviar({
        from,
        to,
        replyTo: { name: '', address: contact.email },
        subject: 'Nova mensagem do formulário de contato',
        text: [
          `Nome: ${contact.nome}`,
          `E-mail: ${contact.email}`,
          `Telefone: ${contact.telefone}`,
          '',
          contact.mensagem,
        ].join('\n'),
      });
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? error.code
          : undefined;
      const responseCode =
        error && typeof error === 'object' && 'responseCode' in error
          ? error.responseCode
          : undefined;
      const codigo =
        typeof code === 'string' && /^E[A-Z0-9_]{1,24}$/.test(code)
          ? code
          : 'desconhecido';
      const status =
        typeof responseCode === 'number' && Number.isInteger(responseCode)
          ? responseCode
          : 'sem resposta';
      this.logger.error(
        `Falha no envio da mensagem de contato (código ${codigo}, status ${status}).`,
      );
      throw new ServiceUnavailableException('Envio de contato indisponível.');
    }
  }
}
