import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AjudaCampo, AjudaCampoComponent } from './ajuda-campo.component';

@Component({
  imports: [AjudaCampoComponent],
  template: `
    <form (submit)="$event.preventDefault(); envios = envios + 1">
      <label for="campo-teste">Competência</label>
      <app-ajuda-campo [ajuda]="ajuda()" />
      <input id="campo-teste" value="2026-12-01" />
    </form>
  `,
})
class FormularioTeste {
  readonly ajuda = signal<AjudaCampo>({
    titulo: 'competência',
    descricao: 'Informe a data da prestação.',
  });
  envios = 0;
}

describe(AjudaCampoComponent.name, () => {
  it('abre o tooltip no foco e mantém o valor do campo ao acionar o botão', async () => {
    const fixture = TestBed.createComponent(FormularioTeste);
    await fixture.whenStable();
    const form: HTMLElement = fixture.nativeElement;
    const botao = form.querySelector('button');
    if (!botao) throw new Error('Botão de ajuda ausente');
    botao.focus();
    await fixture.whenStable();

    expect(
      document.body.querySelector('ngb-tooltip-window')?.textContent,
    ).toContain('Informe a data da prestação.');
    expect(botao.getAttribute('aria-describedby')).toBeTruthy();
    botao.click();
    expect(fixture.componentInstance.envios).toBe(0);
    expect(form.querySelector('input')?.value).toBe('2026-12-01');
  });

  it('abre o popover com o exemplo e fecha com Escape', async () => {
    const fixture = TestBed.createComponent(FormularioTeste);
    fixture.componentInstance.ajuda.update((ajuda) => ({
      ...ajuda,
      exemplo: '10/06/2026',
    }));
    await fixture.whenStable();
    const form: HTMLElement = fixture.nativeElement;
    const botao = form.querySelector('button');
    if (!botao) throw new Error('Botão de ajuda ausente');
    botao.focus();
    botao.click();
    await fixture.whenStable();

    const popover = document.body.querySelector('ngb-popover-window');
    expect(popover?.parentElement).toBe(document.body);
    expect(popover?.textContent).toContain('10/06/2026');
    botao.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();

    expect(document.body.querySelector('ngb-popover-window')).toBeNull();
    expect(document.activeElement).toBe(botao);
    expect(fixture.componentInstance.envios).toBe(0);
  });
});
