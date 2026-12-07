import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import { CadastroService } from '../cadastro/cadastro.service';
import { loginGuard } from './login.guard';

@Component({ template: '' })
class TelaDeTeste {}

describe('loginGuard', () => {
  const isAuthenticated = vi.fn<AuthService['isAuthenticated']>();
  const conta = vi.fn<CadastroService['conta']>();

  beforeEach(() => {
    isAuthenticated.mockReset().mockReturnValue(true);
    conta.mockReset().mockReturnValue(of({ id: 1, role: 'USUARIO' }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: TelaDeTeste, canActivate: [loginGuard] },
          { path: 'admin/tarefas', component: TelaDeTeste },
          { path: 'admin', component: TelaDeTeste },
        ]),
        { provide: AuthService, useValue: { isAuthenticated } },
        { provide: CadastroService, useValue: { conta } },
      ],
    });
  });

  it('redireciona para o painel se a sessão estiver ativa', async () => {
    await RouterTestingHarness.create('/login');
    expect(TestBed.inject(Router).url).toBe('/admin');
  });

  it('redireciona para a tarefa ao entrar com um link de aviso', async () => {
    const aviso = 'a'.repeat(48);
    await RouterTestingHarness.create(`/login?aviso=${aviso}`);
    expect(TestBed.inject(Router).url).toBe(`/admin/tarefas?aviso=${aviso}`);
  });

  it('exibe o login sem consultar a conta quando não há sessão local', async () => {
    isAuthenticated.mockReturnValue(false);
    await RouterTestingHarness.create('/login');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(conta).not.toHaveBeenCalled();
  });

  it('exibe o login quando a API rejeita a sessão', async () => {
    conta.mockReturnValue(throwError(() => ({ status: 401 })));
    await RouterTestingHarness.create('/login');
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
