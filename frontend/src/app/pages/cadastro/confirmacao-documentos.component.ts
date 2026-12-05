import { Component, computed, input, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  ConfirmacaoDocumentos,
  DocumentoLegal,
  TipoDocumento,
} from './cadastro.service';

export const documentosLinks = {
  TERMOS: { nome: 'Termos de Uso', rota: '/termos-de-uso' },
  PRIVACIDADE: {
    nome: 'Política de Privacidade',
    rota: '/politica-de-privacidade',
  },
};

export function documentosForm(fb: FormBuilder) {
  return fb.nonNullable.group({
    aceitouTermos: [false, Validators.requiredTrue],
    cientePrivacidade: [false, Validators.requiredTrue],
  });
}

export function publicacaoCompleta(documentos: DocumentoLegal[]) {
  return ['TERMOS', 'PRIVACIDADE'].every((tipo) =>
    documentos.some((doc) => doc.tipo === tipo && doc.publicado),
  );
}

export function confirmacao(
  documentos: DocumentoLegal[],
  form: ReturnType<typeof documentosForm>,
): ConfirmacaoDocumentos | undefined {
  const termos = documentos.find(
    (doc) => doc.tipo === 'TERMOS' && doc.publicado,
  );
  const politica = documentos.find(
    (doc) => doc.tipo === 'PRIVACIDADE' && doc.publicado,
  );
  if (!termos || !politica || form.invalid) return undefined;
  return {
    termosId: termos.id,
    privacidadeId: politica.id,
    ...form.getRawValue(),
  };
}

@Component({
  selector: 'app-confirmacao-documentos',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fieldset>
      <legend class="h6 mb-3">Documentos legais</legend>
      @if (documentos().length) {
        @if (!publicados()) {
          <p class="alert alert-secondary" role="status">
            A confirmação ficará disponível após a publicação dos documentos
            legais.
          </p>
        }
        @for (tipo of tipos; track tipo) {
          @if (documento(tipo); as doc) {
            <p class="small mb-2">
              <a
                [routerLink]="links[tipo].rota"
                [queryParams]="{ versao: doc.versao }"
                target="_blank"
                rel="noopener"
              >
                {{ links[tipo].nome }} · {{ doc.versao }}
                <span class="visually-hidden">(abre em nova aba)</span>
              </a>
              @if (!doc.publicado) {
                <span class="text-body-secondary ms-2">Minuta</span>
              }
            </p>
          }
        }
        @if (publicados() && !somenteConsulta()) {
          <div class="form-check mt-3">
            <input
              class="form-check-input"
              type="checkbox"
              id="aceitou-termos"
              [formControl]="form().controls.aceitouTermos"
            />
            <label class="form-check-label" for="aceitou-termos"
              >Li e aceito os Termos de Uso.</label
            >
          </div>
          <div class="form-check mt-2">
            <input
              class="form-check-input"
              type="checkbox"
              id="ciente-privacidade"
              [formControl]="form().controls.cientePrivacidade"
            />
            <label class="form-check-label" for="ciente-privacidade"
              >Li e estou ciente da Política de Privacidade.</label
            >
          </div>
          @if (form().touched && form().invalid) {
            <p class="small text-danger mt-2 mb-0">
              Confirme os dois documentos para continuar.
            </p>
          }
        }
      } @else {
        <p class="text-body-secondary mb-0">
          Os documentos legais estão indisponíveis.
        </p>
      }
    </fieldset>
  `,
})
export class ConfirmacaoDocumentosComponent {
  readonly somenteConsulta = input(false);
  readonly form = input.required<ReturnType<typeof documentosForm>>();
  readonly documentos = input.required<DocumentoLegal[]>();
  protected readonly tipos = ['TERMOS', 'PRIVACIDADE'] as const;
  protected readonly links = documentosLinks;
  protected readonly publicados = computed(() =>
    publicacaoCompleta(this.documentos()),
  );

  protected documento(tipo: TipoDocumento) {
    return this.documentos().find((doc) => doc.tipo === tipo);
  }
}
