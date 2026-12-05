import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { HotToastService } from '@ngxpert/hot-toast';
import { finalize } from 'rxjs';
import {
  FAIXAS_DOCUMENTOS,
  FAIXAS_FATURAMENTO,
  LIMITE_VALOR_CENTAVOS,
  MensalidadesService,
  REGIMES,
  TabelaComercial,
} from '../../../features/simulador-mensalidade/mensalidades.service';

const CAMPOS = [
  { chave: 'simples', rotulo: REGIMES.simples },
  { chave: 'lucroPresumido', rotulo: REGIMES.lucroPresumido },
  { chave: 'socioAdicional', rotulo: 'Por sócio além do primeiro' },
  { chave: 'funcionario', rotulo: 'Por funcionário (CLT)' },
  { chave: 'premium', rotulo: 'Adicional do Plano Premium' },
] as const;

interface Grupo {
  titulo: string;
  campos: { rotulo: string; valor: number | null }[];
}

@Component({
  selector: 'app-tabela-comercial',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './tabela-comercial.component.html',
})
export class TabelaComercialComponent {
  private readonly api = inject(MensalidadesService);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(HotToastService);

  protected readonly grupos = signal<Grupo[] | null>(null);
  protected readonly erro = signal('');
  protected readonly salvando = signal(false);
  protected readonly limiteReais = LIMITE_VALOR_CENTAVOS / 100;

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.erro.set('');
    this.api
      .consultarTabela()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ({ tabela }) => this.preencher(tabela),
        error: (erro: unknown) =>
          this.exibirErro(
            erro,
            'Não foi possível carregar a tabela comercial.',
          ),
      });
  }

  protected salvar(grupos: Grupo[]): void {
    this.erro.set('');
    const valores = grupos.map(({ campos }) =>
      campos.map(({ valor }) =>
        valor === null ? NaN : Math.round(valor * 100),
      ),
    );
    if (
      valores.some((grupo) =>
        grupo.some(
          (valor) =>
            !Number.isInteger(valor) ||
            valor < 0 ||
            valor > LIMITE_VALOR_CENTAVOS,
        ),
      )
    ) {
      this.erro.set(
        'Preencha todos os valores em reais dentro do limite indicado.',
      );
      return;
    }

    const [
      [simples, lucroPresumido, socioAdicional, funcionario, premium],
      documentos,
      faturamento,
    ] = valores;
    this.salvando.set(true);
    this.api
      .salvarTabela({
        simples,
        lucroPresumido,
        socioAdicional,
        funcionario,
        premium,
        documentos,
        faturamento,
      })
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.salvando.set(false)),
      )
      .subscribe({
        next: (tabela) => {
          this.preencher(tabela);
          this.toast.success(
            'Tabela comercial salva. Os novos valores já estão em uso.',
          );
        },
        error: (erro: unknown) =>
          this.exibirErro(erro, 'Não foi possível salvar a tabela comercial.'),
      });
  }

  private preencher(tabela: TabelaComercial | null): void {
    this.grupos.set([
      {
        titulo: 'Valores-base e adicionais',
        campos: CAMPOS.map(({ chave, rotulo }) => ({
          rotulo,
          valor: tabela ? tabela[chave] / 100 : null,
        })),
      },
      {
        titulo: 'Adicionais por documentos fiscais no mês',
        campos: FAIXAS_DOCUMENTOS.map((rotulo, indice) => ({
          rotulo,
          valor: tabela ? tabela.documentos[indice] / 100 : null,
        })),
      },
      {
        titulo: 'Adicionais por faturamento mensal',
        campos: FAIXAS_FATURAMENTO.map((rotulo, indice) => ({
          rotulo,
          valor: tabela ? tabela.faturamento[indice] / 100 : null,
        })),
      },
    ]);
  }

  private exibirErro(erro: unknown, mensagem: string): void {
    if (erro instanceof HttpErrorResponse && erro.status === 401) {
      this.erro.set('Sua sessão expirou. Entre novamente.');
    } else if (erro instanceof HttpErrorResponse && erro.status === 403) {
      this.erro.set(
        'A tabela comercial está disponível apenas para administradores.',
      );
    } else {
      this.erro.set(mensagem);
    }
  }
}
