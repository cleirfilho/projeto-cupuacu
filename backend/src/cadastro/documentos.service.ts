import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DataSource, EntityManager, In, LessThanOrEqual, Not } from 'typeorm';
import {
  ConfirmarDocumentosDto,
  PublicarDocumentoDto,
  SalvarMinutaDto,
} from './cadastro.dto';
import {
  AceiteDocumento,
  DocumentoLegal,
  OrigemAceite,
  TipoDocumento,
} from './cadastro.entities';
import { CadastroTransacoes } from './cadastro.transacoes';

// A minuta inicial é a referência pública até a primeira publicação.
const VERSAO_MODELO = '0.1-minuta';

@Injectable()
export class DocumentosService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly transacoes: CadastroTransacoes,
  ) {}

  async visiveis() {
    const repository = this.dataSource.getRepository(DocumentoLegal);
    const vigentes = await this.vigentes(this.dataSource.manager);
    return Promise.all(
      Object.values(TipoDocumento).map(async (tipo) => {
        const documento =
          vigentes.find((item) => item.tipo === tipo) ??
          (await repository.findOneBy({
            tipo,
            publicado: false,
            versao: VERSAO_MODELO,
          }));
        if (!documento)
          throw new NotFoundException('Documento não encontrado.');
        return documento;
      }),
    );
  }

  async porVersao(tipo: TipoDocumento, versao?: string) {
    if (!versao)
      return (await this.visiveis()).find((doc) => doc.tipo === tipo);
    const documento = await this.dataSource.manager.findOneBy(DocumentoLegal, {
      tipo,
      versao,
      publicado: true,
      vigenteDesde: LessThanOrEqual(new Date()),
    });
    if (!documento) {
      const visivel = (await this.visiveis()).find(
        (doc) => doc.tipo === tipo && doc.versao === versao,
      );
      if (visivel) return visivel;
      throw new NotFoundException('Versão do documento não encontrada.');
    }
    return documento;
  }

  async editor(tipo: TipoDocumento) {
    const [referencia, minuta] = await Promise.all([
      this.porVersao(tipo),
      this.minuta(this.dataSource.manager, tipo),
    ]);
    return { referencia, minuta: minuta && this.comRevisao(minuta) };
  }

  salvarMinuta(tipo: TipoDocumento, dto: SalvarMinutaDto) {
    return this.transacoes.run(async (manager) => {
      const minuta = await this.minuta(manager, tipo);
      this.validarRevisao(minuta, dto.revisao);
      const existente = await manager.findOneBy(DocumentoLegal, {
        tipo,
        versao: dto.versao,
      });
      if (existente && existente.id !== minuta?.id) {
        throw new ConflictException(
          'Informe uma versão nova para este documento.',
        );
      }
      const documento =
        minuta ??
        manager.create(DocumentoLegal, {
          tipo,
          publicado: false,
          vigenteDesde: null,
        });
      documento.versao = dto.versao;
      documento.conteudo = dto.conteudo;
      return this.comRevisao(await manager.save(DocumentoLegal, documento));
    });
  }

  publicar(tipo: TipoDocumento, dto: PublicarDocumentoDto) {
    return this.transacoes.run(async (manager) => {
      const minuta = await this.minuta(manager, tipo);
      if (!minuta)
        throw new ConflictException('Salve uma minuta antes de publicar.');
      this.validarRevisao(minuta, dto.revisao);
      if (/\[[^\r\n]+?\]/.test(minuta.conteudo)) {
        throw new BadRequestException(
          'Preencha os campos entre colchetes antes de publicar.',
        );
      }
      minuta.publicado = true;
      minuta.vigenteDesde = new Date();
      return manager.save(DocumentoLegal, minuta);
    });
  }

  private minuta(manager: EntityManager, tipo: TipoDocumento) {
    return manager.findOne(DocumentoLegal, {
      where: { tipo, publicado: false, versao: Not(VERSAO_MODELO) },
      order: { id: 'DESC' },
    });
  }

  private comRevisao(doc: DocumentoLegal) {
    const revisao = createHash('sha256')
      .update(JSON.stringify([doc.id, doc.versao, doc.conteudo]))
      .digest('hex');
    return { ...doc, revisao };
  }

  private validarRevisao(
    minuta: DocumentoLegal | null,
    revisao: string | null,
  ) {
    if ((minuta && this.comRevisao(minuta).revisao) !== revisao) {
      throw new ConflictException(
        'A minuta mudou. Recarregue o editor para revisar a versão atual.',
      );
    }
  }

  private vigentes(manager: EntityManager) {
    const now = new Date();
    return manager.find(DocumentoLegal, {
      where: { publicado: true, vigenteDesde: LessThanOrEqual(now) },
      order: { vigenteDesde: 'DESC', id: 'DESC' },
    });
  }

  async versoesConfirmadas(
    manager: EntityManager,
    dto: ConfirmarDocumentosDto,
  ) {
    const vigentes = await this.vigentes(manager);
    const termos = vigentes.find(({ tipo }) => tipo === TipoDocumento.TERMOS);
    const privacidade = vigentes.find(
      ({ tipo }) => tipo === TipoDocumento.PRIVACIDADE,
    );
    if (!termos || !privacidade) {
      throw new ServiceUnavailableException(
        'Os documentos legais ainda aguardam publicação.',
      );
    }
    if (termos.id !== dto.termosId || privacidade.id !== dto.privacidadeId) {
      throw new ConflictException({
        code: 'DOCUMENTOS_ATUALIZADOS',
        message:
          'Os documentos mudaram. Leia as versões atuais e confirme novamente.',
      });
    }
    return [termos, privacidade];
  }

  async registrar(
    manager: EntityManager,
    usuarioId: number,
    documentos: DocumentoLegal[],
    origem: OrigemAceite,
  ) {
    // Uma confirmação repetida preserva a data e a origem registradas primeiro.
    const existentes = await manager.findBy(AceiteDocumento, {
      usuarioId,
      documentoId: In(documentos.map((documento) => documento.id)),
    });
    const novos = documentos
      .filter(
        (documento) =>
          !existentes.some((aceite) => aceite.documentoId === documento.id),
      )
      .map((documento) => ({
        usuarioId,
        documentoId: documento.id,
        acao:
          documento.tipo === TipoDocumento.TERMOS
            ? ('ACEITE' as const)
            : ('CIENCIA' as const),
        origem,
      }));
    if (novos.length) await manager.insert(AceiteDocumento, novos);
  }

  async situacao(usuarioId: number) {
    const documentos = await this.visiveis();
    const aceites = await this.dataSource.manager.findBy(AceiteDocumento, {
      usuarioId,
    });
    return {
      documentos,
      pendentes: documentos
        .filter(
          (doc) =>
            doc.publicado &&
            !aceites.some((aceite) => aceite.documentoId === doc.id),
        )
        .map((doc) => doc.id),
    };
  }

  confirmarNaConta(usuarioId: number, dto: ConfirmarDocumentosDto) {
    return this.transacoes.run(async (manager) => {
      const documentos = await this.versoesConfirmadas(manager, dto);
      await this.registrar(manager, usuarioId, documentos, OrigemAceite.CONTA);
    });
  }
}
