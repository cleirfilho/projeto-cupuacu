import { ServiceUnavailableException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function chave() {
  const valor = process.env['NFSE_ENCRYPTION_KEY'] ?? '';
  if (!/^[\da-f]{64}$/i.test(valor)) {
    throw new ServiceUnavailableException(
      'Configure a chave de criptografia da NFS-e no servidor.',
    );
  }
  return Buffer.from(valor, 'hex');
}

export function cifrarCertificado(empresa: number, pfx: Buffer, senha: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', chave(), iv);
  cipher.setAAD(Buffer.from('nfse:a1:' + empresa));
  const dados = Buffer.concat([
    cipher.update(JSON.stringify({ pfx: pfx.toString('base64'), senha })),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), dados]
    .map((parte) => parte.toString('base64'))
    .join('.');
}

export function abrirCertificado(empresa: number, envelope: string) {
  const [iv, tag, dados] = envelope
    .split('.')
    .map((parte) => Buffer.from(parte, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', chave(), iv);
  decipher.setAAD(Buffer.from('nfse:a1:' + empresa));
  decipher.setAuthTag(tag);
  const dadosPfx: { pfx: string; senha: string } = JSON.parse(
    Buffer.concat([decipher.update(dados), decipher.final()]).toString(),
  );
  return { pfx: Buffer.from(dadosPfx.pfx, 'base64'), senha: dadosPfx.senha };
}
