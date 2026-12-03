import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SimuladorMensalidadeComponent } from './simulador-mensalidade.component';

describe('SimuladorMensalidadeComponent', () => {
  const url = '/api/mensalidades/simular';
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function abrirSimulador() {
    const fixture = TestBed.createComponent(SimuladorMensalidadeComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const tela: HTMLElement = fixture.nativeElement;
    return { fixture, tela };
  }

  it('envia uma requisição por alteração e renderiza apenas os valores mais recentes do servidor', async () => {
    const { fixture, tela } = await abrirSimulador();
    const inicial = http.expectOne({ method: 'POST', url });
    expect(inicial.request.body).toEqual({
      regime: 'simples',
      socios: 1,
      funcionarios: 0,
      faixaDocumentos: 0,
      faixaFaturamento: 0,
      plano: 'normal',
      mensalidadeAtual: null,
    });

    tela.querySelector<HTMLInputElement>('#simulador-regime-1')?.click();
    expect(inicial.cancelled).toBe(true);
    const regime = http.expectOne({ method: 'POST', url });
    expect(regime.request.body).toMatchObject({ regime: 'lucroPresumido' });

    const contadores =
      tela.querySelectorAll<HTMLButtonElement>('fieldset button');
    expect(contadores[0].disabled).toBe(true);
    expect(contadores[2].disabled).toBe(true);
    contadores[1].click();
    expect(regime.cancelled).toBe(true);
    expect(http.expectOne(url).request.body).toMatchObject({ socios: 2 });
    contadores[3].click();
    expect(http.expectOne(url).request.body).toMatchObject({ funcionarios: 1 });

    const [documentos, faturamento] = tela.querySelectorAll('select');
    documentos.selectedIndex = 1;
    documentos.dispatchEvent(new Event('change'));
    expect(http.expectOne(url).request.body).toMatchObject({
      faixaDocumentos: 1,
    });
    faturamento.selectedIndex = 2;
    faturamento.dispatchEvent(new Event('change'));
    const atual = http.expectOne(url);
    expect(atual.request.body).toMatchObject({
      faixaDocumentos: 1,
      faixaFaturamento: 2,
    });
    atual.flush({ normal: 46010, premium: 60629, diferenca: null });
    fixture.detectChanges();

    const precos = Array.from(
      tela.querySelectorAll('.card p strong'),
      (preco) => preco.textContent.replace(/\s+/g, ' ').trim(),
    );
    expect(precos).toEqual(['R$ 460,10', 'R$ 606,29']);
  });

  it('envia o plano e a mensalidade atual para o servidor e se recupera de um erro', async () => {
    const { fixture, tela } = await abrirSimulador();
    http
      .expectOne(url)
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();
    expect(tela.querySelector('[role="status"]')?.textContent).toContain(
      'tabela comercial',
    );

    tela.querySelector<HTMLInputElement>('#simulador-plano-1')?.click();
    expect(http.expectOne(url).request.body).toMatchObject({
      plano: 'premium',
    });
    const campo = tela.querySelectorAll<HTMLInputElement>(
      '#simulador-mensalidade-atual',
    )[0];
    campo.value = '1.200,00';
    campo.dispatchEvent(new Event('input'));
    const comparacao = http.expectOne(url);
    expect(comparacao.request.body).toMatchObject({
      plano: 'premium',
      mensalidadeAtual: 120000,
    });
    comparacao.flush({ normal: 24990, premium: 34990, diferenca: 85010 });
    fixture.detectChanges();
    expect(
      tela
        .querySelector('[role="status"] p')
        ?.textContent.replace(/\s+/g, ' ')
        .trim(),
    ).toBe('Economia estimada de R$ 850,10 por mês.');

    campo.value = '400.00';
    campo.dispatchEvent(new Event('input'));
    const invalida = http.expectOne(url);
    expect(invalida.request.body).toMatchObject({ mensalidadeAtual: null });
    invalida.flush({ normal: 24990, premium: 34990, diferenca: null });
    fixture.detectChanges();
    expect(campo.getAttribute('aria-invalid')).toBe('true');
    expect(tela.querySelector('[role="status"] p')).toBeNull();
    expect(tela.querySelector('a')?.href).toContain('Plano%20Premium');
  });
});
