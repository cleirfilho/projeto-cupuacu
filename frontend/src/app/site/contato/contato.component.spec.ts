import { TestBed } from '@angular/core/testing';
import { ContatoComponent } from './contato.component';

describe('ContatoComponent', () => {
  it('oferece uma conversa pelo WhatsApp no lugar do formulário', () => {
    const fixture = TestBed.createComponent(ContatoComponent);
    fixture.detectChanges();

    const section: HTMLElement =
      fixture.nativeElement.querySelector('#contato');
    const link = section.querySelector<HTMLAnchorElement>('a.whatsapp-link');

    expect(link?.href).toBe('https://wa.me/554884649576');
    expect(link?.target).toBe('_blank');
    expect(section.querySelector('form')).toBeNull();
  });
});
