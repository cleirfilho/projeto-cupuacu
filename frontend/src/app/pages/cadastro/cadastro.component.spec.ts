import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { CadastroComponent } from './cadastro.component';
import {
  CADASTRO_API_ORIGIN,
  CadastroPublico,
  DocumentoLegal,
} from './cadastro.service';

const documentos: DocumentoLegal[] = [
  {
    id: 11,
    tipo: 'TERMOS',
    versao: '1.0',
    conteudo: 'Termos',
    vigenteDesde: '2026-01-01',
    publicado: true,
  },
  {
    id: 12,
    tipo: 'PRIVACIDADE',
    versao: '1.0',
    conteudo: 'Política',
    vigenteDesde: '2026-01-01',
    publicado: true,
  },
];

describe('Cadastro público', () => {
  let fixture: ComponentFixture<CadastroComponent>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', () =>
      Object.assign(new EventTarget(), { matches: false }),
    );
    await TestBed.configureTestingModule({
      imports: [CadastroComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CADASTRO_API_ORIGIN, useValue: '' },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CadastroComponent);
    tela = fixture.nativeElement as HTMLElement;
    http.expectOne('/api/documentos-legais').flush(documentos);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  function campo(id: string) {
    const input = tela.querySelector<HTMLInputElement>('#' + id);
    if (!input) throw new Error('Campo não encontrado: ' + id);
    return input;
  }

  function preencher(id: string, valor: string) {
    const input = campo(id);
    input.value = valor;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function selecionar(id: string, valor: string) {
    const select = tela.querySelector<HTMLSelectElement>('#' + id);
    if (!select) throw new Error('Seleção não encontrada: ' + id);
    select.value = valor;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
  }

  function marcar(id: string) {
    campo(id).click();
    fixture.detectChanges();
  }

  function avancar() {
    tela
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  function preencherResponsavel() {
    preencher('responsavel-nome', 'Maria da Silva');
    preencher('responsavel-email', 'maria@example.test');
    preencher('responsavel-cpf', '52998224725');
    preencher('responsavel-celular', '11999998888');
  }

  function preencherEndereco() {
    preencher('responsavel-cep', '01001000');
    preencher('responsavel-logradouro', 'Praça da Sé');
    preencher('responsavel-numero', '12');
    preencher('responsavel-bairro', 'Sé');
    preencher('responsavel-cidade', 'São Paulo');
    selecionar('responsavel-uf', 'SP');
  }

  it('permite criar uma conta sem empresa ou CNPJ', () => {
    preencherResponsavel();
    avancar();
    preencherEndereco();
    avancar();

    expect(campo('incluir-empresa').checked).toBe(false);
    expect(tela.querySelector('#cadastro-empresa-cnpj')).toBeNull();
    avancar();
    preencher('nova-senha', 'Conta@2026');
    preencher('confirmar-senha', 'Conta@2026');
    avancar();
    marcar('aceitou-termos');
    marcar('ciente-privacidade');
    avancar();

    const cadastro = http.expectOne('/api/cadastro');
    const payload = cadastro.request.body as CadastroPublico;
    expect(payload.empresa).toBeUndefined();
    expect(payload.mesmoEndereco).toBeUndefined();
    cadastro.flush({ usuarioId: 3, empresaId: null });
    fixture.detectChanges();
    expect(tela.textContent).toContain('Sua conta foi cadastrada.');
  });

  it('mascara os dados, mantém o endereço manual e pede novo aceite se a versão mudar', () => {
    avancar();
    expect(tela.textContent).toContain('Informe um CPF válido.');
    preencherResponsavel();
    expect(campo('responsavel-cpf').value).toBe('529.982.247-25');
    expect(campo('responsavel-celular').value).toBe('(11) 99999-8888');
    avancar();

    preencher('responsavel-cep', '01001000');
    const buscar = Array.from(tela.querySelectorAll('button')).find((botao) =>
      botao.textContent.includes('Buscar CEP'),
    );
    buscar?.click();
    http
      .expectOne('https://viacep.com.br/ws/01001000/json/')
      .flush({ erro: true });
    fixture.detectChanges();
    expect(tela.textContent).toContain('Preencha o endereço manualmente.');
    preencherEndereco();
    avancar();

    marcar('incluir-empresa');
    avancar();
    expect(tela.textContent).toContain('Informe um CNPJ válido.');
    preencher('cadastro-empresa-cnpj', '12abc34501de35');
    expect(campo('cadastro-empresa-cnpj').value).toBe('12.ABC.345/01DE-35');
    preencher('cadastro-empresa-razao', 'Empresa de teste');
    marcar('mesmo-endereco');
    expect(tela.querySelector('#cadastro-empresa-endereco-cep')).toBeNull();
    avancar();

    preencher('nova-senha', 'Conta@2026');
    preencher('confirmar-senha', 'Conta@2027');
    avancar();
    expect(tela.textContent).toContain('As senhas precisam ser iguais.');
    preencher('confirmar-senha', 'Conta@2026');
    avancar();

    expect(campo('avisos-whatsapp').checked).toBe(false);
    selecionar('como-conheceu', 'OUTRO');
    avancar();
    expect(
      tela.querySelector('#detalhe-origem[aria-invalid=true]'),
    ).not.toBeNull();
    preencher('detalhe-origem', 'Em um evento local');
    marcar('aceitou-termos');
    marcar('ciente-privacidade');
    avancar();

    const primeira = http.expectOne('/api/cadastro');
    const payload = primeira.request.body as CadastroPublico;
    expect(payload).toMatchObject({
      mesmoEndereco: true,
      avisosWhatsapp: false,
      detalheComoConheceu: 'Em um evento local',
      documentos: {
        termosId: 11,
        privacidadeId: 12,
        aceitouTermos: true,
        cientePrivacidade: true,
      },
    });
    expect(payload.empresa).toMatchObject({ cnpj: '12.ABC.345/01DE-35' });
    expect(payload.empresa?.endereco).toBeUndefined();
    primeira.flush(
      {
        code: 'DOCUMENTOS_ATUALIZADOS',
        message: 'Confirme as versões atuais.',
      },
      { status: 409, statusText: 'Conflict' },
    );
    http
      .expectOne('/api/documentos-legais')
      .flush([{ ...documentos[0], id: 21, versao: '1.1' }, documentos[1]]);
    fixture.detectChanges();
    expect(
      tela.querySelector('a[href="/termos-de-uso?versao=1.1"]'),
    ).not.toBeNull();
    expect(campo('aceitou-termos').checked).toBe(false);
    expect(campo('ciente-privacidade').checked).toBe(false);

    avancar();
    http.expectNone('/api/cadastro');
    marcar('aceitou-termos');
    marcar('ciente-privacidade');
    avancar();
    const segunda = http.expectOne('/api/cadastro');
    expect((segunda.request.body as CadastroPublico).documentos.termosId).toBe(
      21,
    );
    segunda.flush(
      { usuarioId: 3, empresaId: 7 },
      { status: 201, statusText: 'Created' },
    );
    fixture.detectChanges();
    expect(tela.textContent).toContain(
      'Sua conta e sua empresa foram cadastradas.',
    );
  });
});
