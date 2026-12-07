import type { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { smtpOptions } from './smtp';

interface MensagemEmail {
  from: string;
  to: string;
  subject: string;
  text: string;
  replyTo?: { name: string; address: string };
  attachments?: {
    filename: string;
    content: string | Buffer;
    contentType: string;
  }[];
}

export function prepararEnvioEmail(
  config: ConfigService,
  prazos: {
    connectionTimeout: number;
    greetingTimeout?: number;
    socketTimeout: number;
  },
): ((mensagem: MensagemEmail) => Promise<void>) | null {
  if (config.get<string>('resend') === 'true') {
    const chave = config.get<string>('RESEND_API_KEY')?.trim();
    if (!chave) return null;

    return async ({ to, replyTo, attachments, ...mensagem }) => {
      const resposta = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${chave}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...mensagem,
          to: to
            .split(',')
            .map((endereco) => endereco.trim())
            .filter(Boolean),
          reply_to: replyTo?.address,
          attachments: attachments?.map(
            ({ filename, content, contentType }) => {
              const arquivo =
                typeof content === 'string' ? Buffer.from(content) : content;
              return {
                filename,
                content: arquivo.toString('base64'),
                content_type: contentType,
              };
            },
          ),
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(prazos.socketTimeout),
      });
      await resposta.body?.cancel();
      if (!resposta.ok) {
        throw Object.assign(new Error('O Resend recusou o envio do e-mail.'), {
          code: 'ERESEND',
          responseCode: resposta.status,
        });
      }
    };
  }

  const smtp = smtpOptions(config);
  if (!smtp) return null;

  return async (mensagem) => {
    await createTransport({ ...smtp, ...prazos }).sendMail(mensagem);
  };
}
