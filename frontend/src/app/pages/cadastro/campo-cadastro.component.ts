import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { mascarar, Mascara, semMascara } from './formulario';

@Component({
  selector: 'app-campo-cadastro',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <label [for]="campoId()" class="form-label">{{ rotulo() }}</label>
    <input
      [id]="campoId()"
      [type]="tipo()"
      [formControl]="controle()"
      [attr.autocomplete]="autocomplete() || null"
      [attr.inputmode]="mascara() && mascara() !== 'cnpj' ? 'numeric' : null"
      [class.is-invalid]="invalido()"
      [attr.aria-invalid]="invalido()"
      [attr.aria-describedby]="invalido() ? campoId() + '-erro' : null"
      class="form-control"
      (input)="formatar($event)"
    />
    @if (invalido()) {
      <div [id]="campoId() + '-erro'" class="invalid-feedback">
        @if (controle().hasError('maxlength')) {
          Use até
          {{ controle().getError('maxlength').requiredLength }} caracteres.
        } @else {
          {{ erro() }}
        }
      </div>
    }
  `,
})
export class CampoCadastroComponent {
  readonly campoId = input.required<string>();
  readonly controle = input.required<FormControl<string>>();
  readonly rotulo = input.required<string>();
  readonly tipo = input('text');
  readonly autocomplete = input('');
  readonly mascara = input<Mascara>();
  readonly erro = input('Confira este campo.');

  protected invalido() {
    return this.controle().touched && this.controle().invalid;
  }

  protected formatar(event: Event) {
    const mascara = this.mascara();
    if (!mascara) return;
    const input = event.target as HTMLInputElement;
    const formatado = mascarar(input.value, mascara);
    if (formatado === input.value) return;
    const ateCursor = semMascara(
      input.value.slice(0, input.selectionStart ?? input.value.length),
      mascara,
    ).length;
    input.value = formatado;
    this.controle().setValue(formatado);
    let cursor = Math.min(ateCursor, formatado.length);
    while (
      cursor < formatado.length &&
      semMascara(formatado.slice(0, cursor), mascara).length < ateCursor
    ) {
      cursor++;
    }
    input.setSelectionRange(cursor, cursor);
  }
}
