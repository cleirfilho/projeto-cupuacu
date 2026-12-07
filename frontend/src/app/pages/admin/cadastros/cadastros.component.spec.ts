import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NgbModal, NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { AuthService } from '../../../core/auth/auth.service';
import { CADASTRO_API_ORIGIN } from '../../cadastro/cadastro.service';
import { CadastrosComponent } from './cadastros.component';

describe('Redefinição de senha no cadastro administrativo', () => {
  let fixture: ComponentFixture<CadastrosComponent>;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [CadastrosComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CADASTRO_API_ORIGIN, useValue: '' },
        { provide: AuthService, useValue: { getAccessToken: () => 'admin' } },
      ],
    });
    TestBed.inject(NgbModalConfig).animation = false;
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CadastrosComponent);
    http.expectOne('/api/conta').flush({ id: 1, role: 'ADMIN' });
    http.expectOne('/api/admin/cadastros/usuarios').flush([
      { id: 2, nome: 'Conta ativa', email: 'ativa@example.test', ativo: true },
      {
        id: 3,
        nome: 'Conta pendente',
        email: 'pendente@example.test',
        ativo: false,
        pendente: true,
      },
    ]);
    await fixture.whenStable();
  });

  afterEach(() => {
    TestBed.inject(NgbModal).dismissAll();
    http.verify();
  });

  function preencher(id: string, valor: string) {
    const campo = document.querySelector<HTMLInputElement>(`#${id}`);
    if (!campo) throw new Error(`Campo ausente: ${id}`);
    campo.value = valor;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }

  it('envia apenas a senha confirmada para a conta selecionada', async () => {
    const botoes = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    );
    const definir = botoes.find(
      (botao) => botao.textContent.trim() === 'Definir senha',
    );
    expect(
      botoes.some((botao) => botao.textContent.trim() === 'Redefinir senha'),
    ).toBe(true);
    definir?.click();
    await fixture.whenStable();

    const dialogo = document.querySelector<HTMLElement>('ngb-modal-window');
    expect(dialogo?.textContent).toContain('pendente@example.test');
    const formulario = dialogo?.querySelector<HTMLFormElement>('form');
    const senha = 'Nova senha de teste';

    preencher('nova-senha', senha);
    preencher('confirmar-senha', 'Senha diferente');
    formulario?.requestSubmit();
    await fixture.whenStable();
    http.expectNone('/api/users/3');
    expect(dialogo?.textContent).toContain('As senhas precisam ser iguais.');

    preencher('confirmar-senha', senha);
    formulario?.requestSubmit();
    const pedido = http.expectOne({ method: 'PATCH', url: '/api/users/3' });
    expect(pedido.request.body).toEqual({ senha });
    pedido.flush({ id: 3 });
    await fixture.whenStable();
    expect(document.querySelector('ngb-modal-window')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Senha redefinida.',
    );
  });

  it('envia a senha inicial quando o administrador a informa no novo convite', async () => {
    const tela = fixture.nativeElement as HTMLElement;
    tela.querySelector<HTMLButtonElement>('header button')?.click();
    http
      .expectOne('/api/empresas')
      .flush([
        { id: 5, razaoSocial: 'Empresa de teste', cnpj: '04252011000110' },
      ]);
    await fixture.whenStable();

    expect(document.querySelector('#nova-senha')).toBeNull();
    document.querySelector<HTMLInputElement>('#senha-no-convite')?.click();
    const modoExistente = Array.from(
      document.querySelectorAll<HTMLButtonElement>('ngb-modal-window button'),
    ).find((botao) => botao.textContent.trim() === 'Empresa existente');
    modoExistente?.click();
    await fixture.whenStable();

    const empresa =
      document.querySelector<HTMLSelectElement>('#empresa-existente');
    if (!empresa) throw new Error('Seleção de empresa ausente.');
    empresa.selectedIndex = 1;
    empresa.dispatchEvent(new Event('change', { bubbles: true }));
    preencher('painel-nome', 'Novo usuário');
    preencher('painel-email', 'novo@example.test');
    const senha = 'Senha inicial de teste';
    preencher('nova-senha', senha);
    preencher('confirmar-senha', senha);
    document
      .querySelector<HTMLFormElement>('#novo-usuario-form')
      ?.requestSubmit();

    const pedido = http.expectOne({
      method: 'POST',
      url: '/api/admin/cadastros',
    });
    expect(pedido.request.body).toMatchObject({
      usuario: { nome: 'Novo usuário', email: 'novo@example.test' },
      acesso: { senha, confirmarSenha: senha },
      empresaId: 5,
      papel: 'MEMBRO',
    });
    pedido.flush({ empresaId: 5, vinculoId: 7, conviteEnviado: true });
    http.expectOne('/api/admin/cadastros/usuarios').flush([]);
    await fixture.whenStable();
  });
});
