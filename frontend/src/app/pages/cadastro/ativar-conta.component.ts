import {
  afterNextRender,
  Component,
  DestroyRef,
  inject,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ThemePickerComponent } from '../../core/theme/theme-picker.component';
import { BrandLogoComponent } from '../../core/brand/brand-logo.component';
import { AcessoFormComponent } from './acesso-form.component';
import {
  CadastroService,
  Convite,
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
import { acessoForm } from './formulario';

@Component({
  selector: 'app-ativar-conta',
  imports: [
    RouterLink,
    BrandLogoComponent,
    ThemePickerComponent,
    AcessoFormComponent,
    ConfirmacaoDocumentosComponent,
  ],
  template: `
    <main class="cadastro-page min-vh-100">
      <div class="container cadastro-shell py-4 py-md-5">
        <header class="d-flex justify-content-between align-items-center mb-4">
          <a
            routerLink="/"
            class="d-flex align-items-center gap-2 fw-bold text-body-emphasis text-decoration-none"
          >
            <app-brand-logo [tamanho]="48" alt="" />
            Kupuassu
          </a>
          <app-theme-picker />
        </header>
        <section class="card bg-body-tertiary rounded-4 shadow-sm">
          <div class="card-body p-4 p-md-5">
            <h1 class="h2 fw-bold mb-3">Convite para o Kupuassu</h1>
            @if (concluido()) {
              <p class="alert alert-success" role="status">
                Convite aceito. Entre para acessar a empresa.
              </p>
              <a routerLink="/login" class="btn btn-primary">Entrar</a>
            } @else if (convite(); as dados) {
              <p>
                Você recebeu um convite para <strong>{{ dados.empresa }}</strong
                >.
              </p>
              <form (submit)="ativar($event)" novalidate>
                @if (dados.definirSenha) {
                  <app-acesso-form [form]="acesso" />
                }
                @if (dados.confirmarDocumentos) {
                  <div class="my-4">
                    @if (carregando()) {
                      <p role="status">Carregando documentos…</p>
                    } @else if (erroDocumentos()) {
                      <p class="alert alert-danger" role="alert">
                        {{ erroDocumentos() }}
                      </p>
                      <button
                        type="button"
                        class="btn btn-outline-primary"
                        (click)="carregarDocumentos()"
                      >
                        Recarregar documentos
                      </button>
                    } @else {
                      <app-confirmacao-documentos
                        [form]="confirmacoes"
                        [documentos]="documentos()"
                      />
                    }
                  </div>
                }
                <button
                  type="submit"
                  class="btn btn-primary"
                  [disabled]="
                    enviando() ||
                    (dados.confirmarDocumentos && !pronto(documentos()))
                  "
                >
                  {{
                    enviando()
                      ? 'Confirmando…'
                      : dados.confirmarDocumentos
                        ? 'Ativar conta e aceitar convite'
                        : 'Aceitar convite'
                  }}
                </button>
              </form>
            } @else if (!erro()) {
              <p class="text-body-secondary" role="status">
                Verificando o convite…
              </p>
            }
            @if (erro()) {
              <p class="alert alert-danger mt-3 mb-0" role="alert">
                {{ erro() }}
              </p>
            }
          </div>
        </section>
      </div>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './cadastro.component.css',
})
export class AtivarContaComponent {
  private readonly api = inject(CadastroService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private token = '';
  protected readonly convite = signal<Convite | null>(null);
  protected readonly documentos = signal<DocumentoLegal[]>([]);
  protected readonly erro = signal('');
  protected readonly erroDocumentos = signal('');
  protected readonly concluido = signal(false);
  protected readonly enviando = signal(false);
  protected readonly carregando = signal(false);
  protected readonly acesso = acessoForm(this.fb);
  protected readonly confirmacoes = documentosForm(this.fb);
  protected readonly pronto = publicacaoCompleta;

  constructor() {
    afterNextRender(() => {
      this.token = this.route.snapshot.fragment ?? '';
      if (!/^[a-f0-9]{64}$/.test(this.token)) {
        this.erro.set('Abra o link completo enviado no e-mail de convite.');
        return;
      }
      this.api
        .convite(this.token)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (convite) => {
            this.convite.set(convite);
            if (convite.confirmarDocumentos) this.carregarDocumentos();
          },
          error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
        });
    });
  }

  protected carregarDocumentos() {
    this.carregando.set(true);
    this.erroDocumentos.set('');
    this.api
      .documentos(true)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.carregando.set(false)),
      )
      .subscribe({
        next: (documentos) => this.documentos.set(documentos),
        error: (error: unknown) =>
          this.erroDocumentos.set(mensagemCadastro(error)),
      });
  }

  protected ativar(event: SubmitEvent) {
    event.preventDefault();
    const convite = this.convite();
    if (!convite || this.enviando()) return;
    this.erro.set('');

    const documentos = convite.confirmarDocumentos
      ? confirmacao(this.documentos(), this.confirmacoes)
      : undefined;
    if (convite.definirSenha) {
      this.acesso.markAllAsTouched();
      if (this.acesso.invalid) return;
    }
    if (convite.confirmarDocumentos) {
      this.confirmacoes.markAllAsTouched();
      if (!documentos) return;
    }

    this.enviando.set(true);
    this.api
      .ativar(
        this.token,
        convite.definirSenha ? this.acesso.getRawValue() : undefined,
        documentos,
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.enviando.set(false)),
      )
      .subscribe({
        next: () => {
          this.acesso.reset();
          this.token = '';
          this.concluido.set(true);
        },
        error: (error: unknown) => {
          this.erro.set(mensagemCadastro(error));
          if (documentosAtualizados(error)) {
            this.confirmacoes.reset();
            this.documentos.set([]);
            this.carregarDocumentos();
          }
        },
      });
  }
}
