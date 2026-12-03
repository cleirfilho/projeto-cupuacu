import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

export const LIMITE_PESSOAS = 10_000;
export const LIMITE_VALOR_CENTAVOS = 100_000_000;

export const REGIMES = {
  simples: 'Simples Nacional / MEI',
  lucroPresumido: 'Lucro Presumido',
};

export const FAIXAS_DOCUMENTOS = [
  'Até 10',
  'De 11 a 30',
  'De 31 a 60',
  'Acima de 60',
];
export const FAIXAS_FATURAMENTO = [
  'Até R$ 25.000',
  'Acima de R$ 25.000 até R$ 50.000',
  'Acima de R$ 50.000 até R$ 100.000',
  'Acima de R$ 100.000',
];

export interface TabelaComercial {
  simples: number;
  lucroPresumido: number;
  socioAdicional: number;
  funcionario: number;
  premium: number;
  documentos: number[];
  faturamento: number[];
}

export interface DadosSimulacao {
  regime: keyof typeof REGIMES;
  socios: number;
  funcionarios: number;
  faixaDocumentos: number;
  faixaFaturamento: number;
  plano: 'normal' | 'premium';
  mensalidadeAtual: number | null;
}

export interface ResultadoSimulacao {
  normal: number;
  premium: number;
  diferenca: number | null;
}

@Injectable({ providedIn: 'root' })
export class MensalidadesService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly tabelaUrl = '/api/admin/tabela-comercial';

  simular(dados: DadosSimulacao) {
    return this.http.post<ResultadoSimulacao>(
      '/api/mensalidades/simular',
      dados,
    );
  }

  consultarTabela() {
    return this.http.get<{ tabela: TabelaComercial | null }>(
      this.tabelaUrl,
      this.autorizacao(),
    );
  }

  salvarTabela(tabela: TabelaComercial) {
    return this.http.put<TabelaComercial>(
      this.tabelaUrl,
      tabela,
      this.autorizacao(),
    );
  }

  private autorizacao() {
    return {
      headers: {
        Authorization: 'Bearer ' + (this.auth.getAccessToken() ?? ''),
      },
    };
  }
}
