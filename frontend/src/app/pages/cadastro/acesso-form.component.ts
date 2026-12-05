import { Component, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { AcessoForm } from './formulario';

@Component({
  selector: 'app-acesso-form',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="row g-3">
      <div class="col-sm-6">
        <label class="form-label" for="nova-senha">Senha</label>
        @let senhaInvalida =
          form().controls.senha.invalid && form().controls.senha.touched;
        <input
          id="nova-senha"
          [type]="visivel() ? 'text' : 'password'"
          class="form-control"
          autocomplete="new-password"
          [formControl]="form().controls.senha"
          [class.is-invalid]="senhaInvalida"
          [attr.aria-invalid]="senhaInvalida"
          aria-describedby="nova-senha-ajuda"
        />
        <div id="nova-senha-ajuda" class="form-text">
          Use pelo menos 8 caracteres e até 72 bytes.
        </div>
      </div>
      <div class="col-sm-6">
        <label class="form-label" for="confirmar-senha">Confirme a senha</label>
        @let confirmacaoInvalida =
          form().controls.confirmarSenha.touched &&
          form().invalid &&
          (form().controls.confirmarSenha.invalid ||
            form().hasError('senhasDiferentes'));
        <input
          id="confirmar-senha"
          [type]="visivel() ? 'text' : 'password'"
          class="form-control"
          autocomplete="new-password"
          [formControl]="form().controls.confirmarSenha"
          [class.is-invalid]="confirmacaoInvalida"
          [attr.aria-invalid]="confirmacaoInvalida"
          aria-describedby="confirmar-senha-ajuda"
        />
        <div id="confirmar-senha-ajuda" class="form-text" aria-live="polite">
          @if (form().controls.confirmarSenha.value) {
            {{
              form().hasError('senhasDiferentes')
                ? 'As senhas precisam ser iguais.'
                : 'As senhas são iguais.'
            }}
          } @else if (form().controls.confirmarSenha.touched) {
            Confirme sua senha.
          }
        </div>
      </div>
      <div class="col-12">
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary"
          [attr.aria-pressed]="visivel()"
          (click)="visivel.set(!visivel())"
        >
          {{ visivel() ? 'Ocultar senhas' : 'Exibir senhas' }}
        </button>
      </div>
    </div>
  `,
})
export class AcessoFormComponent {
  readonly form = input.required<AcessoForm>();
  protected readonly visivel = signal(false);
}
