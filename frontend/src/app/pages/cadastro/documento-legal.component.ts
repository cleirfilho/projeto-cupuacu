import { DatePipe } from '@angular/common';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { BrandLogoComponent } from '../../core/brand/brand-logo.component';
import { ThemePickerComponent } from '../../core/theme/theme-picker.component';
import { FooterComponent } from '../../site/footer/footer.component';
import {
  CadastroService,
  mensagemCadastro,
  TipoDocumento,
} from './cadastro.service';
import { documentosLinks } from './confirmacao-documentos.component';

@Component({
  selector: 'app-documento-legal',
  imports: [
    DatePipe,
    RouterLink,
    BrandLogoComponent,
    ThemePickerComponent,
    FooterComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <main class="container py-4 py-md-5" style="max-width: 52rem">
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
      <h1 class="display-6 fw-bold mb-3">{{ titulo }}</h1>
      @if (estado(); as dados) {
        @if (dados.erro) {
          <p class="alert alert-danger" role="alert">{{ dados.erro }}</p>
          <a [routerLink]="rotaAtual" [queryParams]="{}"
            >Consultar a versão disponível</a
          >
        } @else if (dados.documento; as documento) {
          <p class="text-body-secondary pb-3 border-bottom">
            Versão {{ documento.versao }} ·
            @if (documento.vigenteDesde) {
              Vigência a partir de
              <time [attr.datetime]="documento.vigenteDesde">{{
                documento.vigenteDesde | date: 'dd/MM/yyyy' : 'UTC'
              }}</time>
            } @else {
              Data de vigência a definir
            }
          </p>
          @if (!documento.publicado) {
            <p class="alert alert-warning">Minuta para revisão.</p>
          }
          @for (linha of dados.linhas; track $index) {
            @if (linha.startsWith('## ')) {
              <h2 class="h5 mt-4 mb-2">{{ linha.slice(3) }}</h2>
            } @else {
              <p class="lh-lg">{{ linha }}</p>
            }
          }
        } @else {
          <p class="text-body-secondary" role="status">Carregando documento…</p>
        }
      }
    </main>
    <app-footer />
  `,
})
export class DocumentoLegalComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CadastroService);
  private readonly tipo = this.route.snapshot.data['tipo'] as TipoDocumento;
  protected readonly titulo = documentosLinks[this.tipo].nome;
  protected readonly rotaAtual = documentosLinks[this.tipo].rota;
  protected readonly estado = toSignal(
    this.route.queryParamMap.pipe(
      switchMap((params) =>
        this.api.documento(this.tipo, params.get('versao') ?? undefined).pipe(
          map((documento) => ({
            documento,
            erro: '',
            linhas: documento.conteudo
              .split(/\r?\n/)
              .filter((linha) => linha.trim()),
          })),
          catchError((error: unknown) =>
            of({ documento: null, linhas: [], erro: mensagemCadastro(error) }),
          ),
          startWith({ documento: null, linhas: [], erro: '' }),
        ),
      ),
    ),
  );
}
