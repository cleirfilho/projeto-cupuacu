import { DOCUMENT } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { NgbPopover, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';

export interface AjudaCampo {
  titulo: string;
  descricao: string;
  exemplo?: string;
  orientacao?: string;
  link?: string;
}

@Component({
  selector: 'app-ajuda-campo',
  imports: [NgbPopover, NgbTooltip],
  templateUrl: './ajuda-campo.component.html',
  styles: [
    ':host { display: inline-flex; flex: none; vertical-align: middle; }',
    'button { inline-size: 1.5rem; block-size: 1.5rem; line-height: 1; }',
    'button:focus-visible { outline: 2px solid var(--bs-emphasis-color); outline-offset: 2px; }',
  ],
})
export class AjudaCampoComponent {
  readonly ajuda = input.required<AjudaCampo>();
  readonly contexto = input('');
  readonly posicao = input<NgbPopover['placement']>('auto');
  protected readonly aberto = signal(false);

  private readonly documento = inject(DOCUMENT);

  protected abriuPopover(botao: HTMLButtonElement) {
    this.aberto.set(true);
    const id = botao.getAttribute('aria-describedby');
    const popup = id ? this.documento.getElementById(id) : null;
    const link = popup?.querySelector('a');
    if (link) {
      popup?.setAttribute('role', 'dialog');
      popup?.setAttribute('aria-label', this.ajuda().titulo);
      if (this.documento.activeElement === botao) link.focus();
    }
  }
}
