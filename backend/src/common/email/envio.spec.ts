import { ConfigService } from '@nestjs/config';
import { prepararEnvioEmail } from './envio';

const prazos = { connectionTimeout: 5_000, socketTimeout: 8_000 };
const config = new ConfigService({
  resend: 'true',
  RESEND_API_KEY: 're_teste',
});
const mensagem = {
  from: 'site@example.com',
  to: 'cliente@example.com, copia@example.com',
  subject: 'NFS-e',
  text: 'Segue o documento.',
};

describe('prepararEnvioEmail com Resend', () => {
  afterEach(() => jest.restoreAllMocks());

  it('envia por HTTPS com destinatários, endereço de resposta e anexos em Base64', async () => {
    const requisicao = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json({ id: 'email-enviado' }));
    const enviar = prepararEnvioEmail(config, prazos)!;
    const xml = '<NFSe>Prestação</NFSe>';
    const pdf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0xff]);

    await enviar({
      ...mensagem,
      replyTo: { name: '', address: 'resposta@example.com' },
      attachments: [
        { filename: 'nota.xml', content: xml, contentType: 'application/xml' },
        { filename: 'nota.pdf', content: pdf, contentType: 'application/pdf' },
      ],
    });

    expect(requisicao).toHaveBeenCalledTimes(1);
    const [url, opcoes] = requisicao.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(opcoes).toMatchObject({
      method: 'POST',
      headers: {
        Authorization: 'Bearer re_teste',
        'Content-Type': 'application/json',
      },
    });
    expect(JSON.parse(String(opcoes?.body))).toEqual({
      ...mensagem,
      to: ['cliente@example.com', 'copia@example.com'],
      reply_to: 'resposta@example.com',
      attachments: [
        {
          filename: 'nota.xml',
          content: Buffer.from(xml).toString('base64'),
          content_type: 'application/xml',
        },
        {
          filename: 'nota.pdf',
          content: pdf.toString('base64'),
          content_type: 'application/pdf',
        },
      ],
    });
  });

  it('retorna indisponibilidade sem chave válida mesmo com SMTP configurado', () => {
    const semChave = new ConfigService({
      resend: 'true',
      RESEND_API_KEY: ' ',
      SMTP_HOST: 'smtp.example.com',
      SMTP_USER: 'site@example.com',
      SMTP_PASS: 'senha-ficticia',
    });

    expect(prepararEnvioEmail(semChave, prazos)).toBeNull();
  });

  it('reporta o status de rejeição sem incluir o conteúdo da resposta do Resend', async () => {
    const requisicao = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        Response.json({ message: 'Conteúdo privado' }, { status: 403 }),
      );
    const enviar = prepararEnvioEmail(config, prazos)!;

    await expect(enviar(mensagem)).rejects.toMatchObject({
      code: 'ERESEND',
      responseCode: 403,
      message: 'O Resend recusou o envio do e-mail.',
    });
    expect(requisicao).toHaveBeenCalledTimes(1);
  });
});
