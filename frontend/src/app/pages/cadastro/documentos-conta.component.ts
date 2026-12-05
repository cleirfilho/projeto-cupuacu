import { Component, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder } from '@angular/forms';
import { finalize } from 'rxjs';
import {
  CadastroService,
  DocumentoLegal,
  documentosAtualizados,
  mensagemCadastro,
} from './cadastro.service';
import {
  ConfirmacaoDocumentosComponent,
  confirmacao,
  documentosForm,
  publicacaoCompleta,
} from './confirmacao-documentos.component';

@Component({
  selector: 'app-documentos-conta',
  imports: [ConfirmacaoDocumentosComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <header
      class="mb-4 p-3 p-md-4 bg-primary-subtle border border-primary-subtle rounded-4"
    >
      <h2 class="h3 mb-0">Termos de Uso e Política de Privacidade</h2>
    </header>
    @if (carregando()) {
      <p role="status" class="text-body-secondary">Carregando documentos…</p>
    } @else if (documentos().length) {
      <form
        class="card bg-body-tertiary shadow-sm p-3 p-md-4"
        (submit)="confirmar($event)"
        novalidate
      >
        <app-confirmacao-documentos
          [form]="form"
          [documentos]="documentos()"
          [somenteConsulta]="publicados(documentos()) && !pendentes().length"
        />
        @if (publicados(documentos()) && pendentes().length) {
          <div class="mt-3">
            <button
              type="submit"
              class="btn btn-primary"
              [disabled]="enviando()"
            >
              Confirmar documentos
            </button>
          </div>
        } @else if (publicados(documentos())) {
          <p class="alert alert-success mt-3 mb-0" role="status">
            Você já confirmou as versões vigentes dos documentos do site.
          </p>
        }
      </form>
    } @else {
      <button
        type="button"
        class="btn btn-outline-primary"
        (click)="carregar()"
      >
        Recarregar documentos
      </button>
    }
    @if (erro()) {
      <p class="alert alert-danger mt-3" role="alert">{{ erro() }}</p>
    }
  `,
})
export class DocumentosContaComponent {
  private readonly api = inject(CadastroService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly form = documentosForm(inject(FormBuilder));
  protected readonly documentos = signal<DocumentoLegal[]>([]);
  protected readonly pendentes = signal<number[]>([]);
  protected readonly carregando = signal(false);
  protected readonly enviando = signal(false);
  protected readonly erro = signal('');
  protected readonly publicados = publicacaoCompleta;

  constructor() {
    this.carregar();
    this.api.mudancaDocumentos$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.form.reset();
        this.carregar();
      });
  }

  protected carregar() {
    this.carregando.set(true);
    this.api
      .documentosDaConta()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.carregando.set(false)),
      )
      .subscribe({
        next: ({ documentos, pendentes }) => {
          this.documentos.set(documentos);
          this.pendentes.set(pendentes);
        },
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  protected confirmar(event: SubmitEvent) {
    event.preventDefault();
    this.form.markAllAsTouched();
    const confirmacaoAtual = confirmacao(this.documentos(), this.form);
    if (!confirmacaoAtual || !this.pendentes().length || this.enviando()) return;
    this.enviando.set(true);
    this.erro.set('');
    this.api
      .confirmarNaConta(confirmacaoAtual)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.enviando.set(false)),
      )
      .subscribe({
        error: (error: unknown) => {
          this.erro.set(mensagemCadastro(error));
          if (documentosAtualizados(error)) {
            this.form.reset();
            this.documentos.set([]);
            this.carregar();
          }
        },
      });
  }
}
