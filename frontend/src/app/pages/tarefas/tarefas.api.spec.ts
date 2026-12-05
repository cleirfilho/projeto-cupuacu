import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import { TarefasApi } from './tarefas.api';

describe('API de tarefas autenticada', () => {
  it('distingue push sem configuração de notificações bloqueadas no navegador', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), { provide: AuthService, useValue: {} }],
    });
    const solicitarPermissao = vi.fn().mockResolvedValue('denied');
    const registrar = vi.fn();
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('PushManager', vi.fn());
    vi.stubGlobal('Notification', { requestPermission: solicitarPermissao });
    vi.stubGlobal('navigator', { serviceWorker: { register: registrar } });
    try {
      const tarefas = TestBed.inject(TarefasApi);
      await expect(tarefas.push('', false)).rejects.toThrow(
        'configuradas no servidor',
      );
      expect(solicitarPermissao).not.toHaveBeenCalled();
      await expect(tarefas.push('chave-publica', false)).rejects.toThrow(
        'bloqueadas no navegador',
      );
      expect(registrar).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('envia o token atual na leitura, escrita e transferência de documentos', async () => {
    let token = 'sessao-inicial';
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { getAccessToken: () => token } },
      ],
    });
    const tarefas = TestBed.inject(TarefasApi);
    const http = TestBed.inject(HttpTestingController);
    const lista = tarefas.get('itens?empresa=1');
    const consulta = http.expectOne('/api/tarefas/itens?empresa=1');
    expect(consulta.request.headers.get('Authorization')).toBe(
      'Bearer sessao-inicial',
    );
    consulta.flush([]);
    expect(await lista).toEqual([]);
    token = 'sessao-renovada';
    const leitura = tarefas.enviar('itens/1/leitura', {});
    const marcar = http.expectOne({
      url: '/api/tarefas/itens/1/leitura',
      method: 'POST',
    });
    expect(marcar.request.headers.get('Authorization')).toBe(
      'Bearer sessao-renovada',
    );
    marcar.flush({});
    await leitura;
    const download = tarefas.baixar(1, 2, 'arquivo.pdf');
    const arquivo = http.expectOne('/api/tarefas/itens/1/arquivos/2');
    expect(arquivo.request.headers.get('Authorization')).toBe(
      'Bearer sessao-renovada',
    );
    expect(arquivo.request.responseType).toBe('blob');
    arquivo.flush(null, { status: 403, statusText: 'Forbidden' });
    await expect(download).rejects.toMatchObject({ status: 403 });
    http.verify();
  });
});
