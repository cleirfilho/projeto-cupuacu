import { Component, input } from '@angular/core';

@Component({
  selector: 'app-brand-logo',
  host: { class: 'd-inline-flex flex-shrink-0 align-middle' },
  template: `
    <img
      class="logo-clara rounded-circle"
      src="/Images/logos/kupuassu-clara.webp"
      srcset="
        /Images/logos/kupuassu-clara-160.webp 160w,
        /Images/logos/kupuassu-clara.webp     320w
      "
      [attr.sizes]="tamanho() + 'px'"
      loading="lazy"
      decoding="async"
      [width]="tamanho()"
      [height]="tamanho()"
      [alt]="alt()"
    />
    <img
      class="logo-escura rounded-circle"
      src="/Images/logos/kupuassu-escura.webp"
      srcset="
        /Images/logos/kupuassu-escura-160.webp 160w,
        /Images/logos/kupuassu-escura.webp     320w
      "
      [attr.sizes]="tamanho() + 'px'"
      loading="lazy"
      decoding="async"
      [width]="tamanho()"
      [height]="tamanho()"
      [alt]="alt()"
    />
  `,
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
