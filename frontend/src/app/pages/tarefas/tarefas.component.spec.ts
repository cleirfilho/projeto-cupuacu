import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HotToastService } from '@ngxpert/hot-toast';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { CadastroService } from '../cadastro/cadastro.service';
import { Config, TarefasApi } from './tarefas.api';
import { TarefasComponent } from './tarefas.component';

describe('Painel de tarefas', () => {
  const config: Config = {
    categorias: ['Fiscal'],
    equipe: [],
    usuarios: [],
    fuso: 'America/Rio_Branco',
    hoje: '2026-12-05',
    push: '',
  };
  const toast = { error: vi.fn(), success: vi.fn() };
  const enviar = vi.fn();
  const get = vi.fn(
    async (path: string): Promise<unknown> => (path === 'config' ? config : []),
  );

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'tarefas', component: TarefasComponent },
          {
            path: 'publicadas',
            component: TarefasComponent,
            data: { tela: 'Tarefas publicadas' },
          },
        ]),
        {
          provide: CadastroService,
          useValue: {
            empresas: () =>
              of([{ id: 1, ativa: true, razaoSocial: 'Empresa' }]),
            conta: () => of({ id: 1, role: 'ADMIN' }),
          },
        },
        {
          provide: TarefasApi,
          useValue: {
            get,
            enviar,
          },
        },
        { provide: HotToastService, useValue: toast },
      ],
    });
  });

  async function abrirFormulario(url: string) {
    const harness = await RouterTestingHarness.create(url);
    const tela = harness.routeNativeElement;
    if (!tela) throw new Error('Tela de tarefas ausente.');
    await vi.waitFor(() => {
      const botao = tela.querySelector<HTMLButtonElement>('header button');
      if (!botao || botao.disabled) throw new Error('Criação indisponível.');
      botao.click();
    });
    await harness.fixture.whenStable();
    const form = tela.querySelector('form');
    if (!form) throw new Error('Formulário de tarefas ausente.');
    return { harness, form };
  }

  function preencher(form: HTMLFormElement, nome: string, valor: string) {
    const campo = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      `[name="${nome}"]`,
    );
    if (!campo) throw new Error(`Campo ${nome} ausente.`);
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  }

  function enviarFormulario(form: HTMLFormElement) {
    const botao = form.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    );
    if (!botao) throw new Error('Botão de envio ausente.');
    botao.click();
  }

  it('mostra os chamados pessoais e de outras empresas no painel administrativo', async () => {
    const base = {
      tipo: 'Chamado',
      status: 'Aberto',
      criado: '2026-12-05',
      descricao: '',
    };
    const pessoal = { ...base, id: 7, empresa: null, titulo: 'Dúvida pessoal' };
    const empresarial = {
      ...base,
      id: 8,
      empresa: 2,
      titulo: 'Dúvida da outra empresa',
    };
    get.mockImplementation(async (path) => {
      if (path === 'config') return config;
      if (path === 'itens') return [pessoal, empresarial];
      if (path === 'itens/7')
        return { ...pessoal, historico: [], arquivos: [] };
      return [];
    });
    const harness = await RouterTestingHarness.create('/tarefas');
    const painel = harness.routeNativeElement;
    await vi.waitFor(() => {
      expect(painel?.textContent).toContain(empresarial.titulo);
      expect(painel?.textContent).toContain(pessoal.titulo);
    });
    const botoes = () => Array.from(painel?.querySelectorAll('button') ?? []);
    botoes()
      .find((botao) => botao.textContent?.includes(pessoal.titulo))
      ?.click();
    await vi.waitFor(() =>
      expect(painel?.querySelector('article')?.textContent).toContain(
        pessoal.titulo,
      ),
    );
    botoes()
      .find((botao) => botao.textContent?.trim() === 'Voltar à lista')
      ?.click();
    await harness.fixture.whenStable();

    expect(painel?.textContent).toContain(empresarial.titulo);
    expect(get).not.toHaveBeenCalledWith('itens/pessoais');
    expect(get).not.toHaveBeenCalledWith('itens?empresa=1');
  });

  it('avisa no toast quando faltam dados no chamado e impede o envio', async () => {
    const { form } = await abrirFormulario('/tarefas');
    enviarFormulario(form);

    expect(toast.error).toHaveBeenCalledWith(
      'Confira o assunto e a descrição da solicitação.',
    );
    expect(enviar).not.toHaveBeenCalled();
  });

  it('mostra a validação da API no toast e confirma quando a tarefa é salva', async () => {
    const { harness, form } = await abrirFormulario('/publicadas');
    enviar
      .mockRejectedValueOnce(
        new HttpErrorResponse({
          status: 400,
          error: { message: ['Confira o vencimento.', 'Use uma data futura.'] },
        }),
      )
      .mockResolvedValueOnce({});
    preencher(form, 'titulo', 'Entrega fiscal');
    preencher(form, 'descricao', 'Enviar os documentos');
    preencher(form, 'prazo', '2026-12-15');
    const empresas = form.querySelector<HTMLSelectElement>('[name="empresas"]');
    if (!empresas) throw new Error('Empresas destinatárias ausentes.');
    empresas.options[0].selected = true;
    empresas.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();

    enviarFormulario(form);
    await harness.fixture.whenStable();

    expect(toast.error).toHaveBeenCalledWith(
      'Confira o vencimento. Use uma data futura.',
    );
    expect(toast.success).not.toHaveBeenCalled();

    enviarFormulario(form);
    await harness.fixture.whenStable();

    expect(toast.success).toHaveBeenCalledWith('Registro salvo.');
    expect(harness.routeNativeElement?.querySelector('form')).toBeNull();
  });
});
