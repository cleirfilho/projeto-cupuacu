import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  Ambiente,
  DpsJsonRequest,
  NfseCertificate,
  NotaPreparada,
  Tomador,
} from '@useinvio/nfse-sdk';
import { X509Certificate } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { createTransport } from 'nodemailer';
import { isEmail } from 'class-validator';
import { DataSource } from 'typeorm';
import { CadastroTransacoes } from '../cadastro/cadastro.transacoes';
import { AtorCadastro, EmpresasService } from '../cadastro/empresas.service';
import { smtpOptions } from '../common/email/smtp';
import { abrirCertificado, cifrarCertificado } from './nfse.crypto';
import {
  CancelarNfseDto,
  ConfigNfseDto,
  FiltrosNfseDto,
  NotaNfseDto,
  RascunhoNfseDto,
  ReferenciaNfseDto,
  SubstituirNfseDto,
} from './nfse.dto';
import { carregarLibXml, carregarSdk } from './nfse.sdk';
import { type Esquema, validarXsd } from './nfse.xsd';

const rede = { timeoutMs: 15000 };
const campos =
  'id, empresa, ambiente, estado, competencia, valorCentavos, dpsId, chave, numero, autorizadoEm, erro, criado, substitui';
interface DocumentoGravado {
  id: number;
  ambiente: Ambiente;
  estado: string;
  dados: string;
  dpsId: string | null;
  nfseXml: string | null;
  chave: string | null;
  numero: string | null;
  substitui: number | null;
}
const admin = (ator: AtorCadastro) => {
  if (ator.role !== 'ADMIN')
    throw new ForbiddenException('Operação reservada à administração.');
};

function elemento(nome: string, valor?: string) {
  if (!valor) return '';
  const xml = valor
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return '<' + nome + '>' + xml + '</' + nome + '>';
}

export function ambienteEmissao(producao: boolean, simular: boolean): Ambiente {
  return producao && !simular ? 'producao' : 'restrita';
}

@Injectable()
export class NfseService {
  constructor(
    private readonly db: DataSource,
    private readonly tx: CadastroTransacoes,
    private readonly empresas: EmpresasService,
    private readonly environment: ConfigService,
  ) {}

  empresasDisponiveis(ator: AtorCadastro) {
    return this.empresas.listar(ator);
  }

  private validarXsd(xml: string, ambiente: Ambiente, esquema?: Esquema) {
    const variavel =
      ambiente === 'producao'
        ? 'NFSE_XSD_PRODUCAO_DIR'
        : 'NFSE_XSD_RESTRITA_DIR';
    return validarXsd(
      xml,
      ambiente,
      esquema,
      this.environment.get<string>(variavel),
    );
  }

  private avisar(
    db: DataSource['manager'],
    empresa: number,
    chave: string,
    mensagem: string,
    emissor?: number,
  ) {
    return db.query(
      "INSERT OR IGNORE INTO nfse_avisos(empresa,usuario,chave,mensagem) SELECT ?,u.id,?,? FROM users u WHERE u.ativo=1 AND (u.role='ADMIN' OR u.id=?)",
      [empresa, chave, mensagem, emissor ?? null],
    );
  }

  async avisos(ator: AtorCadastro, empresa: number) {
    await this.acessar(ator, empresa);
    const avisos = await this.db.query(
      'SELECT id,mensagem,criado FROM nfse_avisos WHERE empresa=? AND usuario=? ORDER BY id DESC LIMIT 40',
      [empresa, ator.id],
    );
    if (ator.role !== 'ADMIN') return avisos;
    const [cert]: { dias: number }[] = await this.db.query(
      "SELECT ceil(julianday(validade)-julianday('now')) AS dias FROM nfse_certificados WHERE empresa=? AND ativo=1 AND julianday(validade) <= julianday('now','+30 days')",
      [empresa],
    );
    return cert
      ? [
          {
            id: 0,
            mensagem:
              cert.dias <= 0
                ? 'O certificado A1 está vencido.'
                : 'O certificado A1 vence em ' + cert.dias + ' dia(s).',
          },
          ...avisos,
        ]
      : avisos;
  }

  async referencias(ator: AtorCadastro, empresa: number, tipo: string) {
    await this.acessar(ator, empresa);
    const lista: { id: number; nome: string; dados: string }[] =
      await this.db.query(
        'SELECT id,nome,dados FROM nfse_referencias WHERE empresa=? AND tipo=? ORDER BY nome',
        [empresa, tipo],
      );
    return lista.map((item) => ({
      ...item,
      dados: JSON.parse(item.dados) as Partial<NotaNfseDto>,
    }));
  }

  async salvarReferencia(
    ator: AtorCadastro,
    empresa: number,
    tipo: string,
    nota: ReferenciaNfseDto,
  ) {
    const nome = nota.nome.trim();
    if (!nome)
      throw new BadRequestException(
        'Informe um nome para identificar o cadastro.',
      );
    const dados =
      tipo === 'tomadores'
        ? {
            nomeTomador: nota.nomeTomador,
            documentoTomador: nota.documentoTomador,
            emailTomador: nota.emailTomador,
            nifTomador: nota.nifTomador,
            semNifTomador: nota.semNifTomador,
            paisTomador: nota.paisTomador,
            cidadeTomador: nota.cidadeTomador,
            estadoTomador: nota.estadoTomador,
            codigoPostalTomador: nota.codigoPostalTomador,
            logradouroTomador: nota.logradouroTomador,
            numeroTomador: nota.numeroTomador,
            bairroTomador: nota.bairroTomador,
          }
        : {
            codigoServico: nota.codigoServico,
            codigoMunicipal: nota.codigoMunicipal,
            nbs: nota.nbs,
            descricao: nota.descricao,
            localPrestacao: nota.localPrestacao,
          };
    if (
      (tipo === 'tomadores' &&
        !nota.documentoTomador &&
        !nota.nifTomador &&
        !nota.semNifTomador) ||
      (tipo === 'servicos' && (!nota.codigoServico || !nota.descricao?.trim()))
    ) {
      throw new BadRequestException(
        'Confira os dados obrigatórios do cadastro.',
      );
    }
    await this.tx.run(async (db) => {
      await this.acessar(ator, empresa, true, db);
      await db.query(
        'INSERT INTO nfse_referencias(empresa,tipo,nome,dados) VALUES(?,?,?,?) ON CONFLICT(empresa,tipo,nome) DO UPDATE SET dados=excluded.dados',
        [empresa, tipo, nome, JSON.stringify(dados)],
      );
    });
    return this.referencias(ator, empresa, tipo);
  }

  async excluirReferencia(
    ator: AtorCadastro,
    empresa: number,
    tipo: string,
    id: number,
  ) {
    await this.tx.run(async (db) => {
      await this.acessar(ator, empresa, true, db);
      await db.query(
        'DELETE FROM nfse_referencias WHERE empresa=? AND tipo=? AND id=?',
        [empresa, tipo, id],
      );
    });
  }

  private acessar(
    ator: AtorCadastro,
    empresa: number,
    editar = false,
    db = this.db.manager,
  ) {
    return this.empresas.acessar(db, ator, empresa, editar);
  }

  private async config(empresa: number, db = this.db.manager) {
    const [r]: { dados: string; versao: number }[] = await db.query(
      'SELECT dados,versao FROM nfse_config WHERE empresa=?',
      [empresa],
    );
    return r
      ? { versao: r.versao, fiscal: JSON.parse(r.dados) as ConfigNfseDto }
      : null;
  }

  private async auditar(
    db: DataSource['manager'],
    ator: AtorCadastro,
    empresa: number,
    operacao: string,
    resultado: string,
    id?: number,
    http?: number,
    inicio?: number,
    xml?: string,
  ) {
    await db.query(
      'INSERT INTO nfse_auditoria(empresa,ator,operacao,resultado,documento,codigoHttp,duracaoMs,xml) VALUES(?,?,?,?,?,?,?,?)',
      [
        empresa,
        ator.id,
        operacao,
        resultado,
        id ?? null,
        http ?? null,
        inicio === undefined ? null : Date.now() - inicio,
        xml ?? null,
      ],
    );
    const mensagens: Record<string, string> = {
      AUTORIZACAO_AUTORIZADA: 'NFS-e autorizada.',
      EMISSAO_REJEITADA: 'A transmissão da NFS-e foi rejeitada.',
      EMISSAO_AGUARDANDO_CONFIRMACAO:
        'A transmissão aguarda confirmação da SEFIN.',
      CANCELAMENTO_CANCELADA: 'NFS-e cancelada.',
      SUBSTITUICAO_SUBSTITUIDA: 'NFS-e substituída.',
    };
    const mensagem = mensagens[operacao + '_' + resultado];
    if (id && mensagem) {
      const [doc]: { ator: number }[] = await db.query(
        'SELECT ator FROM nfse_documentos WHERE id=? AND empresa=?',
        [id, empresa],
      );
      await this.avisar(
        db,
        empresa,
        id + ':' + resultado,
        mensagem + ' Documento #' + id + '.',
        doc?.ator,
      );
    }
  }

  async configuracao(ator: AtorCadastro, empresa: number) {
    const acesso = await this.acessar(ator, empresa);
    const fiscal = (await this.config(empresa))?.fiscal;
    return {
      habilitada: Boolean(fiscal?.habilitada),
      podeEmitir: acesso.podeAdministrar && acesso.empresa.ativa,
      ambiente: ambienteEmissao(Boolean(fiscal?.producao), false),
      fiscal: ator.role === 'ADMIN' ? fiscal : undefined,
    };
  }

  async configurar(ator: AtorCadastro, empresa: number, dados: ConfigNfseDto) {
    admin(ator);
    const acesso = await this.acessar(ator, empresa);
    const anterior = await this.config(empresa);
    const { confirmarProducao, ...fiscal } = dados;
    if (Number(dados.serie) > 49999)
      throw new BadRequestException('Use uma série de 1 a 49999.');
    if (fiscal.producao && !anterior?.fiscal.producao) {
      if (!confirmarProducao || !fiscal.habilitada)
        throw new BadRequestException('Confirme a habilitação de produção.');
      await this.comCertificado(
        empresa,
        acesso.empresa.cnpj,
        (sdk, certificado) =>
          this.convenio(
            sdk,
            certificado,
            fiscal.municipio,
            'producao',
            fiscal.simples,
          ),
      );
    }
    await this.tx.run(async (db) => {
      if ((await this.config(empresa, db))?.versao !== anterior?.versao)
        throw new ConflictException('A configuração fiscal mudou.');
      await db.query(
        'INSERT INTO nfse_config(empresa,dados) VALUES(?,?) ON CONFLICT(empresa) DO UPDATE SET dados=excluded.dados,versao=versao+1',
        [empresa, JSON.stringify(fiscal)],
      );
      await this.auditar(
        db,
        ator,
        empresa,
        'CONFIGURACAO',
        JSON.stringify(fiscal),
      );
      if (fiscal.producao && !anterior?.fiscal.producao) {
        await this.avisar(
          db,
          empresa,
          'producao:' + (anterior?.versao ?? 0),
          'A emissão de NFS-e em produção foi habilitada.',
        );
      }
    });
    return this.configuracao(ator, empresa);
  }

  async certificados(ator: AtorCadastro, empresa: number) {
    admin(ator);
    await this.acessar(ator, empresa);
    return this.db.query(
      'SELECT id,titular,validade,fingerprint,ativo,criado FROM nfse_certificados WHERE empresa=? ORDER BY id DESC',
      [empresa],
    );
  }

  private async certificado(pfx: Buffer, senha: string, cnpj: string) {
    const sdk = await carregarSdk();
    let cert: Certificado | undefined;
    try {
      cert = sdk.NfseCertificate.fromPfx(pfx, senha);
      sdk.assertCertificateForProvider(cert, cnpj);
      return cert;
    } catch {
      cert?.destroy();
      throw new BadRequestException(
        'A1 inválido. Confira arquivo, senha, validade e CNPJ do titular.',
      );
    }
  }

  async cadastrarCertificado(
    ator: AtorCadastro,
    empresa: number,
    pfx: Buffer,
    senha: string,
  ) {
    admin(ator);
    const acesso = await this.acessar(ator, empresa);
    const cert = await this.certificado(pfx, senha, acesso.empresa.cnpj);
    try {
      const envelope = cifrarCertificado(
        empresa,
        pfx,
        senha,
        this.environment.get<string>('NFSE_ENCRYPTION_KEY'),
      );
      await this.tx.run(async (db) => {
        await db.query(
          "UPDATE nfse_certificados SET ativo=0,envelope='' WHERE empresa=? AND ativo=1",
          [empresa],
        );
        await db.query(
          'INSERT INTO nfse_certificados(empresa,envelope,titular,validade,fingerprint,ativo) VALUES(?,?,?,?,?,1)',
          [
            empresa,
            envelope,
            cert.subject,
            cert.notAfter.toISOString(),
            cert.fingerprintSha256,
          ],
        );
        await this.auditar(db, ator, empresa, 'CERTIFICADO', 'CADASTRADO');
      });
    } finally {
      cert.destroy();
    }
    return this.certificados(ator, empresa);
  }

  async desativarCertificado(ator: AtorCadastro, empresa: number) {
    admin(ator);
    await this.acessar(ator, empresa);
    await this.tx.run(async (db) => {
      await db.query(
        "UPDATE nfse_certificados SET ativo=0,envelope='' WHERE empresa=? AND ativo=1",
        [empresa],
      );
      await this.auditar(db, ator, empresa, 'CERTIFICADO', 'DESATIVADO');
    });
  }

  private async comCertificado<T>(
    empresa: number,
    cnpj: string,
    usar: (sdk: Sdk, cert: Certificado, id: number) => Promise<T>,
  ) {
    const [r]: { id: number; envelope: string }[] = await this.db.query(
      'SELECT id,envelope FROM nfse_certificados WHERE empresa=? AND ativo=1',
      [empresa],
    );
    if (!r) throw new BadRequestException('Cadastre um certificado A1 ativo.');
    const segredo = abrirCertificado(
      empresa,
      r.envelope,
      this.environment.get<string>('NFSE_ENCRYPTION_KEY'),
    );
    try {
      const cert = await this.certificado(segredo.pfx, segredo.senha, cnpj);
      try {
        return await usar(await carregarSdk(), cert, r.id);
      } finally {
        cert.destroy();
      }
    } finally {
      segredo.pfx.fill(0);
    }
  }

  private async convenio(
    sdk: Sdk,
    cert: Certificado,
    municipio: string,
    ambiente: Ambiente,
    simples: string,
  ) {
    const r = await sdk
      .consultarConvenio(municipio, cert, ambiente, { ...rede, retries: 0 })
      .catch(() => {
        throw new ServiceUnavailableException(
          'O ADN não respondeu à consulta municipal.',
        );
      });
    if (r.status !== 200 || !r.body?.parametrosConvenio)
      throw new ServiceUnavailableException(
        'O ADN não confirmou o convênio municipal.',
      );
    if (
      simples !== '2' &&
      String(r.body.parametrosConvenio.aderenteEmissorNacional) !== '1'
    ) {
      throw new BadRequestException(
        'Município sem adesão ao Emissor Nacional para este regime.',
      );
    }
    return { ambiente, municipio, status: r.status };
  }

  async testarCertificado(ator: AtorCadastro, empresa: number) {
    admin(ator);
    const acesso = await this.acessar(ator, empresa);
    const config = await this.config(empresa);
    if (!config)
      throw new BadRequestException('Configure o município da empresa.');
    return this.comCertificado(empresa, acesso.empresa.cnpj, (sdk, cert) =>
      this.convenio(
        sdk,
        cert,
        config.fiscal.municipio,
        'restrita',
        config.fiscal.simples,
      ),
    );
  }

  private tomador(d: NotaNfseDto): Tomador | undefined {
    if (d.paisTomador || d.nifTomador || d.semNifTomador) {
      if (
        d.documentoTomador ||
        Boolean(d.nifTomador) === Boolean(d.semNifTomador) ||
        !d.nomeTomador ||
        !d.paisTomador ||
        d.paisTomador === 'BR' ||
        !d.cidadeTomador ||
        !d.estadoTomador ||
        !d.codigoPostalTomador ||
        !d.logradouroTomador ||
        !d.numeroTomador ||
        !d.bairroTomador
      ) {
        throw new BadRequestException(
          'Confira o endereço estrangeiro e informe o NIF ou o motivo de sua ausência.',
        );
      }
      return {
        NIF: d.nifTomador,
        cNaoNIF: d.semNifTomador,
        xNome: d.nomeTomador,
        email: d.emailTomador,
        end: {
          endExt: {
            cPais: d.paisTomador,
            cEndPost: d.codigoPostalTomador,
            xCidade: d.cidadeTomador,
            xEstProvReg: d.estadoTomador,
          },
          xLgr: d.logradouroTomador,
          nro: d.numeroTomador,
          xBairro: d.bairroTomador,
        },
      };
    }
    if (d.documentoTomador)
      return {
        [d.documentoTomador.length === 11 ? 'CPF' : 'CNPJ']: d.documentoTomador,
        xNome: d.nomeTomador,
        email: d.emailTomador,
      };
    if (d.nomeTomador || d.emailTomador)
      throw new BadRequestException(
        'Informe o CPF ou CNPJ do tomador identificado.',
      );
    return undefined;
  }

  private xmlTomador(dados: NotaNfseDto) {
    const t = this.tomador(dados);
    if (!t) return '';
    const exterior = t.end?.endExt;
    const endereco =
      t.end && exterior
        ? '<end><endExt>' +
          elemento('cPais', exterior.cPais) +
          elemento('cEndPost', exterior.cEndPost) +
          elemento('xCidade', exterior.xCidade) +
          elemento('xEstProvReg', exterior.xEstProvReg) +
          '</endExt>' +
          elemento('xLgr', t.end.xLgr) +
          elemento('nro', t.end.nro) +
          elemento('xBairro', t.end.xBairro) +
          '</end>'
        : '';
    return (
      '<toma>' +
      elemento('CNPJ', t.CNPJ) +
      elemento('CPF', t.CPF) +
      elemento('NIF', t.NIF) +
      elemento('cNaoNIF', t.cNaoNIF) +
      elemento('xNome', t.xNome) +
      endereco +
      elemento('email', t.email) +
      '</toma>'
    );
  }

  private payload(
    d: NotaNfseDto,
    c: ConfigNfseDto,
    cnpj: string,
    numero: string,
    ambiente: Ambiente,
  ): DpsJsonRequest {
    return {
      ambiente,
      prestador: {
        cnpj,
        serie: c.serie,
        cLocEmi: c.municipio,
        opSimpNac: c.simples,
        regApTribSN: c.apuracao,
        regEspTrib: c.regime,
      },
      servico: {
        cTribNac: d.codigoServico,
        cLocPrestacao: d.localPrestacao,
        xDescServ: d.descricao,
        cNBS: d.nbs,
      },
      emissao: {
        nDPS: numero,
        dCompet: d.competencia,
        valores: { vServ: d.valor },
        tributacaoMunicipal: {
          tribISSQN: d.iss,
          tpRetISSQN: d.retencao,
          pAliq: d.aliquota,
        },
        tributacaoFederal: {
          piscofins: d.cstPisCofins ? { CST: d.cstPisCofins } : undefined,
          vRetCP: d.retencaoInss,
          vRetIRRF: d.retencaoIrrf,
          vRetCSLL: d.retencaoCsll,
        },
        totTrib: {
          pTotTribSN: d.totalSimples,
          pTotTribFed: d.totalFederal,
          pTotTribEst: d.totalEstadual,
          pTotTribMun: d.totalMunicipal,
        },
      },
    };
  }

  private xmlDps(
    sdk: Sdk,
    dados: NotaNfseDto,
    config: ConfigNfseDto,
    cnpj: string,
    numero: string,
    ambiente: Ambiente,
  ) {
    const dps = sdk.buildDpsFromJson(
      this.payload(dados, config, cnpj, numero, ambiente),
    );
    let xml = config.inscricaoMunicipal
      ? dps.xml.replace(
          /(<prest><CNPJ>\d{14}<\/CNPJ>)/,
          '$1<IM>' + config.inscricaoMunicipal + '</IM>',
        )
      : dps.xml;
    if (dados.codigoMunicipal) {
      xml = xml.replace(
        '</cTribNac>',
        '</cTribNac><cTribMun>' + dados.codigoMunicipal + '</cTribMun>',
      );
    }
    xml = xml.replace('</prest>', '</prest>' + this.xmlTomador(dados));
    if (dados.desconto || dados.deducao) {
      const desconto = dados.desconto
        ? '<vDescCondIncond>' +
          elemento('vDescIncond', dados.desconto) +
          '</vDescCondIncond>'
        : '';
      const deducao = dados.deducao
        ? '<vDedRed>' + elemento('vDR', dados.deducao) + '</vDedRed>'
        : '';
      xml = xml.replace('</vServPrest>', '</vServPrest>' + desconto + deducao);
    }
    if (ambiente === 'restrita') {
      xml = xml
        .replace('</tpEmit>', '</tpEmit><finNFSe>0</finNFSe>')
        .replace('<serv>', '<indDest>0</indDest><serv>');
    }
    const {
      indicadorOperacao,
      consumoPessoal,
      cstIbsCbs,
      classificacaoIbsCbs,
    } = dados;
    if (
      indicadorOperacao ||
      consumoPessoal ||
      cstIbsCbs ||
      classificacaoIbsCbs
    ) {
      if (!indicadorOperacao || !cstIbsCbs || !classificacaoIbsCbs) {
        throw new BadRequestException(
          'Preencha o indicador, o CST e a classificação de IBS/CBS.',
        );
      }
      const operacao =
        (consumoPessoal ? '<indFinal>' + consumoPessoal + '</indFinal>' : '') +
        '<cIndOp>' +
        indicadorOperacao +
        '</cIndOp>';
      const classificacao =
        '<CST>' +
        cstIbsCbs +
        '</CST><cClassTrib>' +
        classificacaoIbsCbs +
        '</cClassTrib>';
      const ibsCbs =
        ambiente === 'producao'
          ? '<finNFSe>0</finNFSe>' +
            operacao +
            '<indDest>0</indDest><valores><trib><gIBSCBS>' +
            classificacao +
            '</gIBSCBS></trib></valores>'
          : operacao + '<valores><trib>' + classificacao + '</trib></valores>';
      xml = xml.replace(
        '</infDPS>',
        '<IBSCBS>' + ibsCbs + '</IBSCBS></infDPS>',
      );
    }
    return { id: dps.id, xml };
  }

  async listar(ator: AtorCadastro, empresa: number, filtros: FiltrosNfseDto) {
    if (empresa === 0) admin(ator);
    else await this.acessar(ator, empresa);
    const clausulas: string[] = [];
    const params: (number | string)[] = [];
    const termos = [
      ['d.empresa = ?', empresa || undefined],
      ['d.ambiente = ?', filtros.ambiente],
      ['d.estado = ?', filtros.estado],
      ['d.ator = ?', filtros.ator],
      ['date(d.autorizadoEm) >= ?', filtros.emissaoDesde],
      ['date(d.autorizadoEm) <= ?', filtros.emissaoAte],
      ['d.competencia >= ?', filtros.competenciaDesde],
      ['d.competencia <= ?', filtros.competenciaAte],
    ] as const;
    for (const [clausula, valor] of termos) {
      if (valor === undefined) continue;
      clausulas.push(clausula);
      params.push(valor);
    }
    if (filtros.busca?.trim()) {
      clausulas.push(
        "(e.cnpj || ' ' || e.razaoSocial || ' ' || coalesce(d.numero,'') || ' ' || coalesce(d.dpsId,'') || ' ' || coalesce(d.chave,'') || ' ' || coalesce(json_extract(d.dados,'$.nomeTomador'),'') || ' ' || coalesce(json_extract(d.dados,'$.documentoTomador'),'') || ' ' || coalesce(json_extract(d.dados,'$.localPrestacao'),'')) LIKE ?",
      );
      params.push('%' + filtros.busca.trim() + '%');
    }
    const onde = clausulas.length ? ' WHERE ' + clausulas.join(' AND ') : '';
    return this.db.query(
      'SELECT ' +
        campos
          .split(', ')
          .map((campo) => 'd.' + campo)
          .join(', ') +
        ' FROM nfse_documentos d JOIN empresas e ON e.id=d.empresa' +
        onde +
        ' ORDER BY d.id DESC LIMIT 25 OFFSET ?',
      [...params, ((filtros.pagina ?? 1) - 1) * 25],
    );
  }

  async dashboard(ator: AtorCadastro, empresa: number) {
    if (empresa === 0) admin(ator);
    else await this.acessar(ator, empresa);
    return this.db.query(
      "SELECT ambiente,estado,substr(coalesce(autorizadoEm,competencia),1,7) AS mes,count(*) AS total,sum(CASE WHEN ambiente='producao' AND estado='AUTORIZADA' THEN valorCentavos ELSE 0 END) AS faturamentoCentavos FROM nfse_documentos WHERE (?=0 OR empresa=?) GROUP BY ambiente,estado,mes ORDER BY mes DESC",
      [empresa, empresa],
    );
  }

  async sincronizarAdn(ator: AtorCadastro, empresa: number, restrita: boolean) {
    admin(ator);
    const { cadastro, ambiente } = await this.contexto(ator, empresa, restrita);
    const [cursor]: { nsu: number }[] = await this.db.query(
      'SELECT nsu FROM nfse_adn_cursor WHERE empresa=? AND ambiente=?',
      [empresa, ambiente],
    );
    const ultimo = cursor?.nsu ?? 0;
    return this.comCertificado(empresa, cadastro.cnpj, async (sdk, cert) => {
      const resposta = await sdk
        .distribuirDfePorNsu(ultimo, cert, ambiente, { ...rede, retries: 0 })
        .catch(() => {
          throw new ServiceUnavailableException(
            'O ADN não respondeu à distribuição por NSU.',
          );
        });
      const lote: unknown = resposta.body?.LoteDFe;
      if (
        resposta.status === 404 ||
        (resposta.status === 200 &&
          resposta.body?.StatusProcessamento === 'DOCUMENTOS_NAO_LOCALIZADOS')
      ) {
        return { ambiente, ultimo, total: 0 };
      }
      if (resposta.status !== 200 || !Array.isArray(lote))
        throw new ServiceUnavailableException(
          'Resposta de distribuição do ADN indisponível.',
        );
      const documentos: {
        nsu: number;
        chave: string;
        tipo: string;
        xml: string;
      }[] = [];
      for (const item of lote) {
        const nsu = Number(item?.NSU);
        const arquivo: unknown = item?.ArquivoXml;
        if (
          !Number.isSafeInteger(nsu) ||
          nsu <= ultimo ||
          typeof arquivo !== 'string'
        ) {
          throw new ServiceUnavailableException(
            'O lote do ADN contém um registro inválido.',
          );
        }
        try {
          const xml = gunzipSync(Buffer.from(arquivo, 'base64'), {
            maxOutputLength: 2 * 1024 * 1024,
          }).toString('utf8');
          documentos.push({
            nsu,
            chave: sdk.assertChaveAcesso(item?.ChaveAcesso),
            tipo: String(item?.TipoDocumento),
            xml,
          });
        } catch {
          throw new ServiceUnavailableException(
            'O ADN não devolveu XML fiscal válido para o lote.',
          );
        }
      }
      documentos.sort((a, b) => a.nsu - b.nsu);
      let total = 0;
      await this.tx.run(async (db) => {
        for (const item of documentos) {
          if (item.tipo === 'NFSE') {
            const nota = sdk.lerNfse(item.xml);
            if (
              nota.ambiente !== ambiente ||
              nota.chaveAcesso !== item.chave ||
              (nota.emitente.CNPJ !== cadastro.cnpj &&
                nota.tomador?.CNPJ !== cadastro.cnpj)
            )
              continue;
          } else {
            const [conhecida] = await db.query(
              'SELECT nsu FROM nfse_adn_documentos WHERE empresa=? AND ambiente=? AND chave=? AND tipo=?',
              [empresa, ambiente, item.chave, 'NFSE'],
            );
            if (!conhecida) continue;
          }
          await db.query(
            'INSERT OR IGNORE INTO nfse_adn_documentos(empresa,ambiente,nsu,chave,tipo,xml) VALUES(?,?,?,?,?,?)',
            [empresa, ambiente, item.nsu, item.chave, item.tipo, item.xml],
          );
          total++;
        }
        await db.query(
          'INSERT INTO nfse_adn_cursor(empresa,ambiente,nsu) VALUES(?,?,?) ON CONFLICT(empresa,ambiente) DO UPDATE SET nsu=max(nsu,excluded.nsu)',
          [empresa, ambiente, documentos.at(-1)?.nsu ?? ultimo],
        );
        await this.auditar(db, ator, empresa, 'DISTRIBUICAO_ADN', ambiente);
      });
      return { ambiente, ultimo: documentos.at(-1)?.nsu ?? ultimo, total };
    });
  }

  async listarAdn(ator: AtorCadastro, empresa: number, restrita: boolean) {
    admin(ator);
    const { ambiente } = await this.contexto(ator, empresa, restrita);
    return this.db.query(
      'SELECT nsu,chave,tipo,ambiente FROM nfse_adn_documentos WHERE empresa=? AND ambiente=? ORDER BY nsu DESC LIMIT 100',
      [empresa, ambiente],
    );
  }

  async eventos(ator: AtorCadastro, empresa: number, id: number) {
    await this.acessar(ator, empresa);
    await this.documento(empresa, id, 'id');
    return this.db.query(
      "SELECT operacao,resultado,criado FROM nfse_auditoria WHERE empresa=? AND documento=? AND operacao IN ('CANCELAMENTO','SUBSTITUICAO') ORDER BY id",
      [empresa, id],
    );
  }

  private async documento(
    empresa: number,
    id: number,
    colunas = '*',
    db = this.db.manager,
  ) {
    const [doc]: DocumentoGravado[] = await db.query(
      'SELECT ' + colunas + ' FROM nfse_documentos WHERE empresa=? AND id=?',
      [empresa, id],
    );
    if (!doc) throw new NotFoundException('Nota não encontrada.');
    return doc;
  }

  async detalhe(ator: AtorCadastro, empresa: number, id: number) {
    await this.acessar(ator, empresa);
    const doc = await this.documento(empresa, id, campos + ',dados');
    return { ...doc, dados: JSON.parse(doc.dados) };
  }

  private async contexto(
    ator: AtorCadastro,
    empresa: number,
    simulacao = false,
  ) {
    if (simulacao) admin(ator);
    const { empresa: cadastro } = await this.acessar(ator, empresa, true);
    const config = await this.config(empresa);
    if (!config || (!simulacao && !config.fiscal.habilitada) || !cadastro.ativa)
      throw new ForbiddenException('Empresa sem emissão habilitada.');
    return {
      cadastro,
      config,
      ambiente: ambienteEmissao(config.fiscal.producao, simulacao),
    };
  }

  async rascunho(ator: AtorCadastro, empresa: number, dados: RascunhoNfseDto) {
    const { ambiente, config } = await this.contexto(ator, empresa);
    const id = await this.tx.run(async (db) => {
      await this.acessar(ator, empresa, true, db);
      if ((await this.config(empresa, db))?.versao !== config.versao)
        throw new ConflictException('A configuração fiscal mudou.');
      await db.query(
        "INSERT INTO nfse_documentos(empresa,ator,ambiente,estado,operacao,dados,competencia,valorCentavos) VALUES(?,?,?,'RASCUNHO',?,?,?,?) ON CONFLICT(empresa,ambiente,operacao) DO UPDATE SET dados=excluded.dados,competencia=excluded.competencia,valorCentavos=excluded.valorCentavos WHERE nfse_documentos.estado='RASCUNHO'",
        [
          empresa,
          ator.id,
          ambiente,
          dados.operacao,
          JSON.stringify(dados),
          dados.competencia ?? '',
          Number(dados.valor?.replace('.', '') ?? '0'),
        ],
      );
      const [{ id }]: { id: number }[] = await db.query(
        'SELECT id FROM nfse_documentos WHERE empresa=? AND ambiente=? AND operacao=?',
        [empresa, ambiente, dados.operacao],
      );
      return id;
    });
    return this.detalhe(ator, empresa, id);
  }

  async validar(
    ator: AtorCadastro,
    empresa: number,
    dados: NotaNfseDto,
    simulacao: boolean,
  ) {
    const { cadastro, config, ambiente } = await this.contexto(
      ator,
      empresa,
      simulacao,
    );
    const sdk = await carregarSdk();
    try {
      const { xml } = this.xmlDps(
        sdk,
        dados,
        config.fiscal,
        cadastro.cnpj,
        '1',
        ambiente,
      );
      await this.validarXsd(xml, ambiente);
      return { xml, ambiente };
    } catch (erro) {
      throw this.erroXml(sdk, erro);
    }
  }

  private erroXml(sdk: Sdk, erro: unknown) {
    if (
      erro instanceof BadRequestException ||
      erro instanceof ServiceUnavailableException
    )
      return erro;
    return erro instanceof sdk.XsdEngineUnavailableError
      ? new ServiceUnavailableException('Motor de validação XSD indisponível.')
      : new BadRequestException(
          erro && typeof erro === 'object' && 'message' in erro
            ? String(erro.message)
            : 'Dados da DPS inválidos.',
        );
  }

  substituir(
    ator: AtorCadastro,
    empresa: number,
    id: number,
    { motivoSubstituicao, ...dados }: SubstituirNfseDto,
  ) {
    return this.emitir(ator, empresa, dados, false, {
      id,
      motivo: motivoSubstituicao,
    });
  }

  async emitir(
    ator: AtorCadastro,
    empresa: number,
    dados: NotaNfseDto,
    simulacao: boolean,
    substituicao?: { id: number; motivo: string },
  ) {
    const contexto = await this.contexto(ator, empresa, simulacao);
    const { cadastro, config } = contexto;
    const original = substituicao
      ? await this.documento(empresa, substituicao.id, 'id,ambiente')
      : undefined;
    const ambiente: Ambiente = original?.ambiente ?? contexto.ambiente;
    if (ambiente === 'producao' && !dados.confirmarProducao)
      throw new BadRequestException(
        'Confirme a emissão de um documento fiscal real.',
      );
    const fiscal = { ...dados, confirmarProducao: undefined };
    return this.comCertificado(
      empresa,
      cadastro.cnpj,
      async (sdk, cert, certId) => {
        await this.convenio(
          sdk,
          cert,
          config.fiscal.municipio,
          ambiente,
          config.fiscal.simples,
        );
        const reserva = await this.tx.run(
          async (db): Promise<{ id: number; nota?: NotaPreparada }> => {
            await this.acessar(ator, empresa, true, db);
            const [existente]: DocumentoGravado[] = await db.query(
              "SELECT id,ambiente,estado,substitui FROM nfse_documentos WHERE empresa=? AND operacao=? ORDER BY estado='RASCUNHO'",
              [empresa, dados.operacao],
            );
            if (
              existente?.estado !== undefined &&
              existente.estado !== 'RASCUNHO'
            ) {
              if (
                existente.ambiente !== ambiente ||
                existente.substitui !== (substituicao?.id ?? null)
              )
                throw new ConflictException(
                  'Este identificador já pertence a outra operação.',
                );
              return { id: existente.id };
            }
            if (existente && existente.ambiente !== ambiente && !simulacao)
              throw new ConflictException(
                'Revise a operação após a mudança de ambiente.',
              );
            const [ativo] = await db.query(
              'SELECT id FROM nfse_certificados WHERE empresa=? AND ativo=1',
              [empresa],
            );
            if (
              (await this.config(empresa, db))?.versao !== config.versao ||
              ativo?.id !== certId
            ) {
              throw new ConflictException(
                'O certificado ou a configuração fiscal mudou. Revise os dados.',
              );
            }
            const anterior = substituicao
              ? await this.documento(
                  empresa,
                  substituicao.id,
                  'chave,estado',
                  db,
                )
              : undefined;
            if (anterior) {
              const [pendente] = await db.query(
                "SELECT id FROM nfse_documentos WHERE substitui=? AND estado<>'REJEITADA'",
                [substituicao?.id],
              );
              if (
                anterior.estado !== 'AUTORIZADA' ||
                !anterior.chave ||
                pendente
              )
                throw new ConflictException(
                  'Nota indisponível para substituição.',
                );
            }
            const sequencia = [empresa, ambiente, config.fiscal.serie];
            await db.query(
              'INSERT INTO nfse_sequencias(empresa,ambiente,serie,ultimo) VALUES(?,?,?,1) ON CONFLICT(empresa,ambiente,serie) DO UPDATE SET ultimo=ultimo+1',
              sequencia,
            );
            const [{ ultimo }]: { ultimo: number }[] = await db.query(
              'SELECT ultimo FROM nfse_sequencias WHERE empresa=? AND ambiente=? AND serie=?',
              sequencia,
            );
            let nota: NotaPreparada;
            try {
              const { id: dpsId, xml: base } = this.xmlDps(
                sdk,
                dados,
                config.fiscal,
                cadastro.cnpj,
                String(ultimo),
                ambiente,
              );
              const xml =
                anterior && substituicao
                  ? base.replace(
                      '</cLocEmi>',
                      '</cLocEmi><subst><chSubstda>' +
                        sdk.assertChaveAcesso(anterior.chave) +
                        '</chSubstda><cMotivo>' +
                        substituicao.motivo +
                        '</cMotivo></subst>',
                    )
                  : base;
              await this.validarXsd(xml, ambiente);
              const signedXml = sdk.signDps(xml, dpsId, cert);
              const certificado = signedXml.match(
                /<X509Certificate>([^<]+)<\/X509Certificate>/,
              )?.[1];
              if (!certificado)
                throw new Error('A DPS assinada não contém o certificado.');
              const x509 = new X509Certificate(
                Buffer.from(certificado, 'base64'),
              );
              if (
                x509.fingerprint256 !== cert.fingerprintSha256 ||
                !sdk.verifyDps(signedXml, x509.toString())
              ) {
                throw new Error(
                  'Não foi possível verificar a assinatura da DPS.',
                );
              }
              nota = { ambiente, dpsId, signedXml, unsignedXml: xml };
              await this.validarXsd(nota.signedXml, ambiente);
            } catch (erro) {
              throw this.erroXml(sdk, erro);
            }
            await db.query(
              "INSERT INTO nfse_documentos(empresa,ator,ambiente,estado,operacao,dados,competencia,valorCentavos,dpsId,dpsXml,substitui) VALUES(?,?,?,'TRANSMITINDO',?,?,?,?,?,?,?) ON CONFLICT(empresa,ambiente,operacao) DO UPDATE SET estado=excluded.estado,ator=excluded.ator,dados=excluded.dados,competencia=excluded.competencia,valorCentavos=excluded.valorCentavos,dpsId=excluded.dpsId,dpsXml=excluded.dpsXml,substitui=excluded.substitui",
              [
                empresa,
                ator.id,
                ambiente,
                dados.operacao,
                JSON.stringify(fiscal),
                dados.competencia,
                Number(dados.valor.replace('.', '')),
                nota.dpsId,
                nota.signedXml,
                substituicao?.id ?? null,
              ],
            );
            const [{ id }]: { id: number }[] = await db.query(
              'SELECT id FROM nfse_documentos WHERE ambiente=? AND dpsId=?',
              [ambiente, nota.dpsId],
            );
            await this.auditar(
              db,
              ator,
              empresa,
              'EMISSAO',
              'TRANSMITINDO',
              id,
            );
            return { id, nota };
          },
        );
        if (reserva.nota) {
          const inicio = Date.now();
          try {
            const r = await sdk.transmitirNotaPreparada(
              reserva.nota,
              cert,
              rede,
            );
            await this.autorizar(
              sdk,
              ator,
              empresa,
              reserva.id,
              r.nfseXml,
              r.status,
              inicio,
            );
          } catch (erro) {
            const resposta =
              erro instanceof sdk.EmitirNotaError ? erro : undefined;
            const estado =
              resposta?.status === 400 &&
              resposta.erros.length &&
              !resposta.erros.some((e) => e.Codigo === 'E0014')
                ? 'REJEITADA'
                : 'AGUARDANDO_CONFIRMACAO';
            const erros =
              resposta?.erros
                .slice(0, 20)
                .map((e) => ({ codigo: e.Codigo, descricao: e.Descricao })) ??
              [];
            await this.tx.run(async (db) => {
              await db.query(
                "UPDATE nfse_documentos SET estado=?,erro=? WHERE id=? AND estado='TRANSMITINDO'",
                [estado, JSON.stringify(erros), reserva.id],
              );
              await this.auditar(
                db,
                ator,
                empresa,
                'EMISSAO',
                estado,
                reserva.id,
                resposta?.status,
                inicio,
              );
            });
          }
        }
        return this.detalhe(ator, empresa, reserva.id);
      },
    );
  }

  private async autorizar(
    sdk: Sdk,
    ator: AtorCadastro,
    empresa: number,
    id: number,
    xml: string,
    http: number,
    inicio: number,
  ) {
    const nota = sdk.lerNfse(xml);
    await this.tx.run(async (db) => {
      const doc = await this.documento(
        empresa,
        id,
        'estado,dpsId,ambiente,substitui',
        db,
      );
      if (
        nota.ambiente !== doc.ambiente ||
        nota.dps.id !== doc.dpsId ||
        nota.cStat !== '100'
      ) {
        throw new Error(
          'A resposta da SEFIN não corresponde à DPS transmitida.',
        );
      }
      if (
        !['TRANSMITINDO', 'AGUARDANDO_CONFIRMACAO', 'REJEITADA'].includes(
          doc.estado,
        )
      )
        return;
      await db.query(
        "UPDATE nfse_documentos SET estado='AUTORIZADA',nfseXml=?,chave=?,numero=?,autorizadoEm=?,erro=NULL WHERE id=?",
        [xml, nota.chaveAcesso, nota.nNFSe, nota.dhProc, id],
      );
      await this.auditar(
        db,
        ator,
        empresa,
        'AUTORIZACAO',
        'AUTORIZADA',
        id,
        http,
        inicio,
      );
      if (doc.substitui) {
        await db.query(
          "UPDATE nfse_documentos SET estado='SUBSTITUIDA' WHERE empresa=? AND id=? AND estado='AUTORIZADA'",
          [empresa, doc.substitui],
        );
        await this.auditar(
          db,
          ator,
          empresa,
          'SUBSTITUICAO',
          'SUBSTITUIDA',
          doc.substitui,
          http,
          inicio,
        );
      }
    });
  }

  async consultar(ator: AtorCadastro, empresa: number, id: number) {
    const acesso = await this.acessar(ator, empresa);
    const doc = await this.documento(empresa, id);
    const { dpsId, chave } = doc;
    if (
      !dpsId ||
      ![
        'TRANSMITINDO',
        'AGUARDANDO_CONFIRMACAO',
        'REJEITADA',
        'CANCELAMENTO_PENDENTE',
      ].includes(doc.estado)
    )
      return this.detalhe(ator, empresa, id);
    return this.comCertificado(
      empresa,
      acesso.empresa.cnpj,
      async (sdk, cert) => {
        const inicio = Date.now();
        try {
          if (doc.estado === 'CANCELAMENTO_PENDENTE') {
            if (!chave) throw new Error('Chave ausente.');
            const r = await sdk.consultarEvento(
              chave,
              '101101',
              cert,
              doc.ambiente,
              { ...rede, retries: 0 },
            );
            const xmlCompactado: unknown = r.body?.eventoXmlGZipB64;
            if (r.status === 200 && typeof xmlCompactado === 'string') {
              const xml = sdk.gunzipBase64(xmlCompactado);
              if (!xml.includes('<chNFSe>' + chave + '</chNFSe>'))
                throw new Error('Evento de outra NFS-e.');
              await this.concluirCancelamento(
                ator,
                empresa,
                id,
                r.status,
                inicio,
                xml,
              );
            } else if (r.status !== 404)
              throw new Error('Evento indisponível.');
          } else {
            const nota = await sdk.recuperarNfsePorDps(
              dpsId,
              cert,
              doc.ambiente,
              { ...rede, retries: 0 },
            );
            if (nota)
              await this.autorizar(
                sdk,
                ator,
                empresa,
                id,
                nota.nfseXml,
                nota.status,
                inicio,
              );
          }
        } catch {
          throw new ServiceUnavailableException(
            'Não foi possível confirmar a DPS na SEFIN.',
          );
        }
        return this.detalhe(ator, empresa, id);
      },
    );
  }

  async cancelar(
    ator: AtorCadastro,
    empresa: number,
    id: number,
    dados: CancelarNfseDto,
  ) {
    const acesso = await this.acessar(ator, empresa, true);
    return this.comCertificado(
      empresa,
      acesso.empresa.cnpj,
      async (sdk, cert) => {
        const nota = await this.tx.run(async (db) => {
          const doc = await this.documento(
            empresa,
            id,
            'estado,chave,ambiente',
            db,
          );
          const [substituicao] = await db.query(
            "SELECT id FROM nfse_documentos WHERE substitui=? AND estado<>'REJEITADA'",
            [id],
          );
          if (doc.estado !== 'AUTORIZADA' || !doc.chave || substituicao)
            throw new ConflictException('Nota indisponível para cancelamento.');
          const evento = sdk.buildCancelamentoFromJson({
            ambiente: doc.ambiente,
            chaveAcesso: doc.chave,
            autor: { CNPJ: acesso.empresa.cnpj },
            cMotivo: dados.motivo,
            xMotivo: dados.justificativa,
          });
          await this.validarXsd(evento.xml, doc.ambiente, 'pedRegEvento');
          await db.query(
            "UPDATE nfse_documentos SET estado='CANCELAMENTO_PENDENTE' WHERE id=?",
            [id],
          );
          await this.auditar(
            db,
            ator,
            empresa,
            'CANCELAMENTO',
            'CANCELAMENTO_PENDENTE',
            id,
          );
          return evento;
        });
        const inicio = Date.now();
        try {
          const r = await sdk.registrarEvento(nota, cert, rede);
          if (r.eventoXml)
            await this.concluirCancelamento(
              ator,
              empresa,
              id,
              r.status,
              inicio,
              r.eventoXml,
            );
        } catch (erro) {
          if (
            erro instanceof sdk.RegistrarEventoError &&
            erro.status === 400 &&
            erro.erros.length
          ) {
            await this.tx.run(async (db) => {
              await db.query(
                "UPDATE nfse_documentos SET estado='AUTORIZADA' WHERE id=?",
                [id],
              );
              await this.auditar(
                db,
                ator,
                empresa,
                'CANCELAMENTO',
                'REJEITADO',
                id,
                erro.status,
                inicio,
              );
            });
            throw new BadRequestException(
              erro.erros.map((e) => e.Codigo + ' ' + e.Descricao),
            );
          }
        }
        return this.detalhe(ator, empresa, id);
      },
    );
  }

  private concluirCancelamento(
    ator: AtorCadastro,
    empresa: number,
    id: number,
    http: number,
    inicio: number,
    xml: string,
  ) {
    return this.tx.run(async (db) => {
      const atual = await this.documento(empresa, id, 'estado', db);
      if (atual.estado !== 'CANCELAMENTO_PENDENTE') return;
      await db.query(
        "UPDATE nfse_documentos SET estado='CANCELADA' WHERE id=?",
        [id],
      );
      await this.auditar(
        db,
        ator,
        empresa,
        'CANCELAMENTO',
        'CANCELADA',
        id,
        http,
        inicio,
        xml,
      );
    });
  }

  async xml(ator: AtorCadastro, empresa: number, id: number) {
    await this.acessar(ator, empresa);
    const doc = await this.documento(empresa, id, 'nfseXml,chave');
    if (!doc.nfseXml || !doc.chave)
      throw new NotFoundException('XML autorizado indisponível.');
    return { conteudo: doc.nfseXml, nome: doc.chave + '.xml' };
  }

  async pdf(ator: AtorCadastro, empresa: number, id: number) {
    const xml = await this.xml(ator, empresa, id);
    const origem = this.environment.get<string>('RTC_DANFSE_URL');
    if (!origem)
      throw new ServiceUnavailableException(
        'Configure o gerador local de DANFSe.',
      );
    try {
      const resposta = await fetch(new URL('/api/danfse', origem), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/xml',
          Accept: 'application/pdf',
        },
        body: xml.conteudo,
        signal: AbortSignal.timeout(rede.timeoutMs),
        redirect: 'error',
      });
      if (
        !resposta.ok ||
        !resposta.headers.get('content-type')?.startsWith('application/pdf')
      ) {
        throw new Error('PDF indisponível.');
      }
      const conteudo = Buffer.from(await resposta.arrayBuffer());
      if (conteudo.subarray(0, 5).toString() !== '%PDF-')
        throw new Error('PDF inválido.');
      return { conteudo, nome: xml.nome.replace(/\.xml$/, '.pdf') };
    } catch {
      throw new ServiceUnavailableException(
        'O gerador local de DANFSe não devolveu um PDF válido.',
      );
    }
  }

  async enviarEmail(ator: AtorCadastro, empresa: number, id: number) {
    await this.acessar(ator, empresa, true);
    const nota = await this.documento(
      empresa,
      id,
      'ambiente,estado,numero,nfseXml,chave',
    );
    if (
      nota.ambiente !== 'producao' ||
      nota.estado !== 'AUTORIZADA' ||
      !nota.nfseXml
    ) {
      throw new BadRequestException(
        'O envio por e-mail exige uma nota de produção autorizada.',
      );
    }
    const sdk = await carregarSdk();
    const { XmlDocument, ParseOption } = await carregarLibXml();
    const doc = XmlDocument.fromBuffer(Buffer.from(nota.nfseXml), {
      option: ParseOption.XML_PARSE_NONET | ParseOption.XML_PARSE_NO_XXE,
    });
    let to: string;
    try {
      to = String(
        doc.eval('string(/n:NFSe/n:infNFSe/n:DPS/n:infDPS/n:toma/n:email)', {
          n: 'http://www.sped.fazenda.gov.br/nfse',
        }),
      );
    } finally {
      doc.dispose();
    }
    if (!isEmail(to))
      throw new BadRequestException(
        'A NFS-e não identifica um e-mail válido para o tomador.',
      );
    const smtp = smtpOptions(this.environment);
    const from = this.environment.get<string>('CONTACT_FROM');
    if (!smtp || !from) {
      throw new ServiceUnavailableException(
        'O SMTP do Cupuaçu não está configurado.',
      );
    }
    const pdf = await this.pdf(ator, empresa, id);
    const mail = createTransport({
      ...smtp,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
    });
    try {
      await mail.sendMail({
        from,
        to,
        subject: 'NFS-e ' + nota.numero,
        text: 'Segue a nota fiscal de serviço emitida para sua conta.',
        attachments: [
          {
            filename: sdk.assertChaveAcesso(nota.chave) + '.xml',
            content: nota.nfseXml,
            contentType: 'application/xml',
          },
          {
            filename: pdf.nome,
            content: pdf.conteudo,
            contentType: 'application/pdf',
          },
        ],
      });
    } catch {
      throw new ServiceUnavailableException(
        'O SMTP não confirmou o envio da nota.',
      );
    }
    await this.auditar(this.db.manager, ator, empresa, 'EMAIL', 'ENVIADO', id);
  }

  async historico(ator: AtorCadastro, empresa: number) {
    admin(ator);
    await this.acessar(ator, empresa);
    return this.db.query(
      'SELECT a.id,a.ator,a.documento,a.operacao,a.resultado,a.codigoHttp,a.duracaoMs,a.criado,d.ambiente FROM nfse_auditoria a LEFT JOIN nfse_documentos d ON d.id=a.documento WHERE a.empresa=? ORDER BY a.id DESC LIMIT 100',
      [empresa],
    );
  }
}

type Sdk = Awaited<ReturnType<typeof carregarSdk>>;
type Certificado = NfseCertificate;
