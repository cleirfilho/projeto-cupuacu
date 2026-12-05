import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Ambiente } from '@useinvio/nfse-sdk';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { carregarLibXml } from './nfse.sdk';

type LibXml = Awaited<ReturnType<typeof carregarLibXml>>;
type Esquema = 'DPS' | 'pedRegEvento';

const validadores = new Map<string, InstanceType<LibXml['XsdValidator']>>();

export async function validarXsd(
  xml: string,
  ambiente: Ambiente,
  esquema: Esquema = 'DPS',
) {
  const assets = join(__dirname, 'assets', 'nfse');
  const pasta =
    process.env[
      ambiente === 'producao'
        ? 'NFSE_XSD_PRODUCAO_DIR'
        : 'NFSE_XSD_RESTRITA_DIR'
    ] ??
    join(
      existsSync(assets) ? assets : join(__dirname, '../assets/nfse'),
      ambiente,
    );
  const motor = await carregarLibXml();
  const option =
    motor.ParseOption.XML_PARSE_NONET | motor.ParseOption.XML_PARSE_NO_XXE;
  const chave = ambiente + '/' + esquema;
  let validador = validadores.get(chave);
  if (!validador) {
    try {
      const prefixo = 'cupuacu-nfse-xsd://' + ambiente + '/' + esquema + '/';
      const arquivos: Record<string, Uint8Array> = {};
      for (const nome of readdirSync(pasta)) {
        if (!nome.endsWith('.xsd')) continue;
        const conteudo = readFileSync(join(pasta, nome), 'utf8').replace(
          '<xs:pattern value="^0{0,4}\\d{1,5}$"/>',
          '<xs:pattern value="0{0,4}\\d{1,5}"/>',
        );
        arquivos[prefixo + nome] = Buffer.from(conteudo);
      }
      const entrada = prefixo + esquema + '_v1.01.xsd';
      if (!arquivos[entrada]) throw new Error('XSD ausente.');
      motor.xmlRegisterInputProvider(
        new motor.XmlBufferInputProvider(arquivos),
      );
      const xsd = motor.XmlDocument.fromBuffer(arquivos[entrada], {
        url: entrada,
        option,
      });
      try {
        validador = motor.XsdValidator.fromDoc(xsd);
        validadores.set(chave, validador);
      } finally {
        xsd.dispose();
      }
    } catch {
      throw new ServiceUnavailableException(
        'Os XSD oficiais do ambiente fiscal não puderam ser carregados.',
      );
    }
  }
  const doc = motor.XmlDocument.fromBuffer(Buffer.from(xml), { option });
  try {
    validador.validate(doc);
  } catch (erro) {
    const mensagem =
      erro && typeof erro === 'object' && 'message' in erro
        ? String(erro.message)
        : 'XML inválido no leiaute oficial do ambiente.';
    throw new BadRequestException(mensagem);
  } finally {
    doc.dispose();
  }
}
