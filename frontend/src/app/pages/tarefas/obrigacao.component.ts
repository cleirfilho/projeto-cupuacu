import {
  Component,
  input,
  output,
  inject,
  signal,
  OnInit,
} from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { HotToastService } from '@ngxpert/hot-toast';
import {
  Arquivo,
  carregarArquivos,
  Config,
  Formulario,
  Modelo,
  TarefasApi,
} from './tarefas.api';
@Component({
  selector: 'app-obrigacao',
  imports: [FormsModule],
  templateUrl: './obrigacao.component.html',
})
export class ObrigacaoComponent implements OnInit {
  readonly empresas = input.required<{ id: number; razaoSocial: string }[]>();
  readonly config = input.required<Config>();
  readonly recorrente = input(false);
  readonly modelo = input<Modelo>();
  readonly salvo = output<void>();
  private api = inject(TarefasApi);
  private readonly toast = inject(HotToastService);
  destino: 'Empresa' | 'Usuário' = 'Empresa';
  ocupado = signal(false);
  datas = signal<{ publicacao: string; prazo: string }[]>([]);
  f: Formulario = {
    titulo: '',
    descricao: '',
    instrucoes: '',
    empresas: [],
    responsavel: null,
    exigencia: 'Ambos',
    prazo: '',
    publicar: true,
    periodicidade: 'Mensal',
    inicio: '',
    fim: '',
    hora: '09:00',
    mes: 1,
    dia: 1,
    antecedencia: 3,
    avisos: {
      publicacao: true,
      email: true,
      push: true,
      dias: [3, 1, 0],
      hora: '09:00',
      repeticoes: 1,
      intervalo: 1,
    },
  };
  ngOnInit() {
    this.f.inicio = this.config().hoje;
    const m = this.modelo();
    if (m) this.f = { ...this.f, ...structuredClone(m.config) };
    if (this.f.destinatario) this.destino = 'Usuário';
  }
  async enviar(form: NgForm, input: HTMLInputElement, previa = false) {
    if (this.ocupado()) return;
    if (form.invalid) {
      input.form
        ?.querySelector<HTMLElement>(
          '.form-control.ng-invalid, .form-select.ng-invalid',
        )
        ?.focus();
      this.toast.error(
        'Confira os campos obrigatórios e os valores informados.',
      );
      return;
    }
    this.ocupado.set(true);
    try {
      const {
        periodicidade,
        inicio,
        fim,
        hora,
        mes,
        dia,
        antecedencia,
        prazo,
        publicar,
        ...base
      } = this.f;
      let arquivos: Arquivo[] | undefined;
      if (input.files?.length) arquivos = await carregarArquivos(input);
      const dados = {
        ...base,
        empresas: this.destino === 'Empresa' ? base.empresas : undefined,
        destinatario:
          this.destino === 'Usuário' ? base.destinatario : undefined,
        responsavel: base.responsavel || undefined,
        arquivos,
      };
      if (this.recorrente()) {
        const body = {
          ...dados,
          periodicidade,
          inicio,
          fim: fim || undefined,
          hora,
          mes,
          dia,
          antecedencia,
        };
        if (previa) {
          this.datas.set(await this.api.enviar('modelos/previa', body));
          return;
        }
        const id = this.modelo()?.id;
        await this.api.enviar(
          id ? 'modelos/' + id : 'modelos',
          body,
          id ? 'PUT' : 'POST',
        );
      } else await this.api.enviar('obrigacoes', { ...dados, prazo, publicar });
      this.salvo.emit();
    } catch (e) {
      this.toast.error(mensagem(e));
    } finally {
      this.ocupado.set(false);
    }
  }
}
export function mensagem(e: unknown) {
  const err = e as {
    error?: { message?: string | string[] };
    message?: string;
  };
  const msg = err.error?.message ?? err.message;
  return Array.isArray(msg)
    ? msg.join(' ')
    : msg || 'Falha ao carregar. Tente novamente.';
}
