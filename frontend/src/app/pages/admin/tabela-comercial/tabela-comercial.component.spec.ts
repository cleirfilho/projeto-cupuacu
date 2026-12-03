import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HotToastService } from '@ngxpert/hot-toast';
import { vi } from 'vitest';
import { AuthService } from '../../../core/auth/auth.service';
import { TabelaComercialComponent } from './tabela-comercial.component';

describe('TabelaComercialComponent', () => {
  it('carrega a tabela em reais e salva os valores editados em centavos', async () => {
    const toast = { success: vi.fn() };
    const url = '/api/admin/tabela-comercial';
    const tabela = {
      simples: 24990,
      lucroPresumido: 37990,
      socioAdicional: 2000,
      funcionario: 4000,
      premium: 10000,
      documentos: [0, 3000, 6000, 10000],
      faturamento: [0, 4000, 8000, 14000],
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: HotToastService, useValue: toast },
        {
          provide: AuthService,
          useValue: { getAccessToken: () => 'token-admin' },
        },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(TabelaComercialComponent);
    fixture.detectChanges();
    const consulta = http.expectOne({ method: 'GET', url });
    expect(consulta.request.headers.get('Authorization')).toBe(
      'Bearer token-admin',
    );
    consulta.flush({ tabela });
    fixture.detectChanges();
    await fixture.whenStable();

    const tela: HTMLElement = fixture.nativeElement;
    const simples =
      tela.querySelectorAll<HTMLInputElement>('#tabela-valor-0-0')[0];
    const faixa =
      tela.querySelectorAll<HTMLInputElement>('#tabela-valor-2-1')[0];
    expect(simples.valueAsNumber).toBe(249.9);
    expect(faixa.valueAsNumber).toBe(40);

    simples.value = '259.99';
    simples.dispatchEvent(new Event('input'));
    faixa.value = '45.05';
    faixa.dispatchEvent(new Event('input'));
    tela
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));

    const atualizacao = http.expectOne({ method: 'PUT', url });
    const atualizada = {
      ...tabela,
      simples: 25999,
      faturamento: [0, 4505, 8000, 14000],
    };
    expect(atualizacao.request.body).toEqual(atualizada);
    expect(atualizacao.request.headers.get('Authorization')).toBe(
      'Bearer token-admin',
    );
    atualizacao.flush(atualizada);
    fixture.detectChanges();
    expect(toast.success).toHaveBeenCalledWith(
      'Tabela comercial salva. Os novos valores já estão em uso.',
    );
    http.verify();
  });
});
