import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  WritableSignal,
  afterNextRender,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject, catchError, map, of, startWith, switchMap } from 'rxjs';
import { WHATSAPP_URL } from '../../core/whatsapp';
import {
  DadosSimulacao,
  FAIXAS_DOCUMENTOS,
  FAIXAS_FATURAMENTO,
  LIMITE_PESSOAS,
  LIMITE_VALOR_CENTAVOS,
  MensalidadesService,
  REGIMES,
} from './mensalidades.service';

const PLANOS = [
  {
    id: 'normal',
    nome: 'Plano Normal',
    itens: [
      'Contabilidade empresarial',
      'Apuração de impostos',
      'Folha de pagamento',
    ],
  },
  {
    id: 'premium',
    nome: 'Plano Premium',
    itens: [
      'Tudo do Plano Normal',
      'Planejamento tributário',
      'Consultoria financeira',
    ],
  },
] as const;

const CALCULANDO = { tipo: 'calculando' } as const;

const formatoReais = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function lerCentavos(valor: string): number | null {
  const texto = valor.trim();
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(texto)) {
    return null;
  }

  const [reais, centavos = ''] = texto.replaceAll('.', '').split(',');
  const total = Number(reais) * 100 + Number(centavos.padEnd(2, '0'));
  return total <= LIMITE_VALOR_CENTAVOS ? total : null;
}

@Component({
  selector: 'app-simulador-mensalidade',
  imports: [FormsModule],
  templateUrl: './simulador-mensalidade.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './simulador-mensalidade.component.css',
})
export class SimuladorMensalidadeComponent {
  private readonly api = inject(MensalidadesService);
  private readonly alteracoes = new Subject<DadosSimulacao>();

  protected readonly regimes = [
    { id: 'simples', nome: REGIMES.simples },
    { id: 'lucroPresumido', nome: REGIMES.lucroPresumido },
  ] as const;
  protected readonly faixasDocumentos = FAIXAS_DOCUMENTOS;
  protected readonly faixasFaturamento = FAIXAS_FATURAMENTO;
  protected readonly limitePessoas = LIMITE_PESSOAS;
  protected readonly planos = PLANOS;

  protected readonly regime = signal<DadosSimulacao['regime']>('simples');
  protected readonly documentos = signal(0);
  protected readonly faturamento = signal(0);
  protected readonly mensalidadeAtual = signal('');
  protected readonly planoSelecionado = signal<(typeof PLANOS)[number]>(
    PLANOS[0],
  );

  protected readonly contadores = [
    { nome: 'Sócios ou titular', minimo: 1, quantidade: signal(1) },
    { nome: 'Funcionários (CLT)', minimo: 0, quantidade: signal(0) },
  ];

  private readonly mensalidadeAtualCentavos = computed(() =>
    lerCentavos(this.mensalidadeAtual()),
  );
  protected readonly mensalidadeInvalida = computed(
    () =>
      !!this.mensalidadeAtual().trim() &&
      this.mensalidadeAtualCentavos() === null,
  );

  protected readonly estado = toSignal(
    this.alteracoes.pipe(
      switchMap((dados) =>
        this.api.simular(dados).pipe(
          map((resultado) => ({ tipo: 'pronto' as const, resultado })),
          startWith(CALCULANDO),
          catchError((erro: unknown) =>
            of({
              tipo: 'erro' as const,
              mensagem:
                erro instanceof HttpErrorResponse && erro.status === 503
                  ? 'A tabela comercial ainda está sendo configurada.'
                  : 'Não foi possível calcular a mensalidade.',
            }),
          ),
        ),
      ),
    ),
    { initialValue: CALCULANDO },
  );

  protected readonly whatsappUrl = computed(
    () =>
      WHATSAPP_URL +
      '?text=' +
      encodeURIComponent(
        `Olá! Gostaria de confirmar os valores e os serviços incluídos no ${this.planoSelecionado().nome}.`,
      ),
  );

  constructor() {
    afterNextRender(() => this.recalcular());
  }

  protected alterar<T>(campo: WritableSignal<T>, valor: T): void {
    campo.set(valor);
    this.recalcular();
  }

  protected recalcular(): void {
    const [socios, funcionarios] = this.contadores;
    this.alteracoes.next({
      regime: this.regime(),
      socios: socios.quantidade(),
      funcionarios: funcionarios.quantidade(),
      faixaDocumentos: this.documentos(),
      faixaFaturamento: this.faturamento(),
      plano: this.planoSelecionado().id,
      mensalidadeAtual: this.mensalidadeAtualCentavos(),
    });
  }

  protected formatarReais(centavos: number): string {
    return formatoReais.format(centavos / 100);
  }
}
