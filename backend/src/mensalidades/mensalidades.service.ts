import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SimulacaoMensalidadeDto,
  SimularMensalidadeDto,
  TabelaComercialDto,
} from './mensalidades.dto';
import { TabelaComercial } from './tabela-comercial.entity';

const TABELA_ATIVA = 1;

@Injectable()
export class MensalidadesService {
  constructor(
    @InjectRepository(TabelaComercial)
    private readonly tabelas: Repository<TabelaComercial>,
  ) {}

  async consultar(): Promise<TabelaComercialDto | null> {
    const tabela = await this.tabelas.findOneBy({ id: TABELA_ATIVA });
    return tabela?.valores ?? null;
  }

  async salvar(valores: TabelaComercialDto): Promise<TabelaComercialDto> {
    await this.tabelas.upsert({ id: TABELA_ATIVA, valores }, ['id']);
    return valores;
  }

  async simular(
    dados: SimularMensalidadeDto,
  ): Promise<SimulacaoMensalidadeDto> {
    const tabela = await this.consultar();
    if (!tabela) {
      throw new ServiceUnavailableException(
        'Tabela comercial ainda não cadastrada.',
      );
    }

    const normal =
      tabela[dados.regime] +
      (dados.socios - 1) * tabela.socioAdicional +
      dados.funcionarios * tabela.funcionario +
      tabela.documentos[dados.faixaDocumentos] +
      tabela.faturamento[dados.faixaFaturamento];
    const premium = normal + tabela.premium;
    const precos = { normal, premium };
    return {
      ...precos,
      diferenca:
        dados.mensalidadeAtual == null
          ? null
          : dados.mensalidadeAtual - precos[dados.plano],
    };
  }
}
