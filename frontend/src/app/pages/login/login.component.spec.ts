import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HotToastService } from '@ngxpert/hot-toast';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import { LoginComponent } from './login.component';

describe('Login', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let form: HTMLFormElement;
  const login = vi.fn<AuthService['login']>();
  const toast = { error: vi.fn() };

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', () =>
      Object.assign(new EventTarget(), { matches: false }),
    );
    login.mockReset();
    toast.error.mockReset();
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login } },
        { provide: HotToastService, useValue: toast },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    form = (fixture.nativeElement as HTMLElement).querySelector(
      'form',
    ) as HTMLFormElement;
  });

  afterEach(() => vi.unstubAllGlobals());

  function submit(email: string, senha: string) {
    const emailInput = form.querySelector<HTMLInputElement>('#email');
    const senhaInput = form.querySelector<HTMLInputElement>('#senha');
    if (!emailInput || !senhaInput) throw new Error('Campos de login ausentes');
    emailInput.value = email;
    senhaInput.value = senha;
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
  }

  it('envia o valor preenchido no navegador mesmo sem eventos de digitação', () => {
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    login.mockReturnValue(of(undefined));
    submit('USUÁRIO@example.test\u00a0', 'Senha de teste');

    expect(login).toHaveBeenCalledWith(
      'USUÁRIO@example.test',
      'Senha de teste',
    );
    expect(navigate).toHaveBeenCalledWith(['/admin']);
  });

  it('libera uma nova tentativa depois de credenciais rejeitadas', async () => {
    const resposta = new Subject<void>();
    login.mockReturnValue(resposta);
    const entrar = form.querySelector<HTMLButtonElement>('[type="submit"]');
    submit('usuario@example.test', 'Senha de teste');
    expect(entrar?.disabled).toBe(true);

    resposta.error(new HttpErrorResponse({ status: 401 }));
    await fixture.whenStable();

    expect(entrar?.disabled).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('E-mail ou senha inválidos.');
  });
});
