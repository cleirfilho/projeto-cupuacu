import { Component, input, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-brand-logo',
  host: { class: 'd-inline-flex flex-shrink-0 align-middle' },
  template: `
    <img
      class="logo-clara rounded-circle"
      src="/Images/logos/kupuassu-clara.webp"
      [width]="tamanho()"
      [height]="tamanho()"
      [alt]="alt()"
    />
    <img
      class="logo-escura rounded-circle"
      src="/Images/logos/kupuassu-escura.webp"
      [width]="tamanho()"
      [height]="tamanho()"
      [alt]="alt()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `
    .logo-escura,
    :host-context([data-bs-theme='dark']) .logo-clara {
      display: none;
    }

    :host-context([data-bs-theme='dark']) .logo-escura {
      display: block;
    }
  `,
})
export class BrandLogoComponent {
  readonly tamanho = input(56);
  readonly alt = input('Kupuassu');
}
