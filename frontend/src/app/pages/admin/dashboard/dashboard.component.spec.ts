import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HotToastService } from '@ngxpert/hot-toast';
import { NEVER, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { appRoutes } from '../../../app.routes';
import { AuthService } from '../../../core/auth/auth.service';
import { ThemeService } from '../../../core/theme/theme.service';
import {
  CadastroService,
  ContaAutenticada,
} from '../../cadastro/cadastro.service';
import { TarefasApi } from '../../tarefas/tarefas.api';
import { AdminBlogService } from '../blog/admin-blog.service';

describe('Dashboard por perfil', () => {
  const tarefa = {
    id: 15,
    titulo: 'Enviar notas fiscais',
    tipo: 'Tarefa',
    status: 'Pendente de envio',
    prazo: '2026-12-15',
    periodicidade: 'Mensal',
  };
  const chamado = {
    id: 16,
    titulo: 'Dúvida sobre a guia',
    tipo: 'Chamado',
    status: 'Aberto',
    criado: '2026-12-01',
  };

  async function abrirDashboard(
    conta: ContaAutenticada | null,
    dados: Record<string, unknown> = {},
  ) {
    const toast = { success: vi.fn(), error: vi.fn() };
    const get = vi.fn(async (path: string) => {
      if (!(path in dados)) throw new Error(`Consulta inesperada: ${path}`);
      return dados[path];
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes),
        { provide: AuthService, useValue: { isAuthenticated: () => true } },
        { provide: AdminBlogService, useValue: {} },
        { provide: ThemeService, useValue: { preference: signal('auto') } },
        { provide: HotToastService, useValue: toast },
        {
          provide: TarefasApi,
          useValue: { get, enviar: vi.fn(async (path: string) => dados[path]) },
        },
        {
          provide: CadastroService,
          useValue: {
            conta: () =>
              conta
                ? of(conta)
                : throwError(() => new Error('Conta indisponível')),
            empresas: () =>
              of([
                { id: 1, razaoSocial: 'Empresa ativa', ativa: true },
                { id: 2, razaoSocial: 'Empresa inativa', ativa: false },
                ...(conta?.role === 'USUARIO'
                  ? [{ id: 3, razaoSocial: 'Outra empresa', ativa: true }]
                  : []),
              ]),
            mudancaDocumentos$: NEVER,
            documentosDaConta: () => of({ documentos: [], pendentes: [] }),
          },
        },
      ],
    });
    const harness = await RouterTestingHarness.create('/admin');
    await harness.fixture.whenStable();
    return {
      harness,
      get,
      toast,
      tela: harness.routeNativeElement as HTMLElement,
    };
  }

  it('mostra os totais administrativos e abre a lista de tarefas pessoais', async () => {
    const { harness, get, tela } = await abrirDashboard(
      { id: 1, role: 'ADMIN' },
      {
        itens: [
          tarefa,
          { ...tarefa, id: 17, status: 'Enviada para análise' },
          { ...tarefa, id: 18, status: 'Concluída' },
          chamado,
          {
            ...chamado,
            id: 19,
            titulo: 'Solicitação encerrada',
            status: 'Encerrado',
          },
        ],
        'itens/pessoais': [tarefa],
        config: { hoje: '2026-12-05', categorias: ['Fiscal'] },
        avisos: [],
      },
    );

    expect(tela.querySelector('nav a[href="/admin/tarefas"]')).not.toBeNull();
    expect(
      [...tela.querySelectorAll('app-dashboard .display-6')].map((el) =>
        el.textContent?.trim(),
      ),
    ).toEqual(['3', '2', '1']);
    expect(tela.textContent).toContain('Ativas: 1');
    expect(tela.textContent).toContain('Resumo operacional');
    expect(
      [...tela.querySelectorAll('app-dashboard dd')].map((el) =>
        el.textContent?.trim(),
      ),
    ).toEqual(['1', '1', '1']);
    const recente = tela.querySelector<HTMLAnchorElement>(
      'app-dashboard a[href*="item=15"]',
    );
    expect(recente?.textContent).toContain(tarefa.titulo);
    expect(recente?.pathname).toBe('/admin/tarefas');
    const parametros = new URLSearchParams(recente?.search);
    expect(parametros.get('item')).toBe('15');
    expect(parametros.get('escopo')).toBe('pessoal');
    const chamados = tela.querySelector(
      'section[aria-labelledby="chamados-em-andamento"]',
    );
    expect(chamados?.textContent).toContain(chamado.titulo);
    expect(chamados?.textContent).toContain('Aberto');
    expect(chamados?.textContent).not.toContain('Solicitação encerrada');
    expect(
      chamados?.querySelector('a[href="/admin/tarefas/chamados?item=16"]'),
    ).not.toBeNull();

    get.mockClear();
    const link = tela.querySelector<HTMLAnchorElement>(
      'app-dashboard a[href*="escopo=pessoal"]',
    );
    const href = link?.getAttribute('href');
    expect(href).toBe('/admin/tarefas?escopo=pessoal');
    await harness.navigateByUrl(href ?? '');
    await vi.waitFor(() => {
      expect(tela.querySelector('app-tarefas')?.textContent).toContain(
        tarefa.titulo,
      );
    });
    expect(get).toHaveBeenCalledWith('itens/pessoais');
    expect(get).not.toHaveBeenCalledWith('itens?empresa=1');
  });

  it('resume as empresas e as tarefas pessoais e abre os detalhes e o formulário na página Tarefas', async () => {
    const { get, tela, harness, toast } = await abrirDashboard(
      { id: 2, role: 'USUARIO' },
      {
        config: { hoje: '2026-12-05', categorias: ['Fiscal'] },
        avisos: [],
        'itens?empresa=1': [tarefa, chamado],
        'itens?empresa=3': [{ ...chamado, id: 23, status: 'Encerrado' }],
        'itens/pessoais': [tarefa, { ...tarefa, id: 25, status: 'Concluída' }],
        chamados: { id: 16 },
        'itens/16': { ...chamado, empresa: 1, historico: [], arquivos: [] },
        'itens/15': {
          ...tarefa,
          empresa: 1,
          descricao: 'Detalhes das notas fiscais do mês',
          historico: [],
          arquivos: [],
        },
      },
    );

    expect(TestBed.inject(Router).url).toBe('/admin/dashboard');
    const menu = tela.querySelector<HTMLAnchorElement>(
      'nav a[href="/admin/tarefas"]',
    );
    expect(menu?.textContent?.trim()).toBe('Tarefas');
    expect(tela.querySelector('app-tarefas')).toBeNull();
    expect(tela.querySelector('app-dashboard h2')?.textContent).toBe(
      'Resumo geral',
    );
    expect(
      [...tela.querySelectorAll('app-dashboard .display-6')].map((el) =>
        el.textContent?.trim(),
      ),
    ).toEqual(['2', '1', '2', '1']);
    expect(tela.textContent).not.toContain('Resumo operacional');
    expect(get).not.toHaveBeenCalledWith('itens');
    expect(get).not.toHaveBeenCalledWith('itens?empresa=2');

    await harness.navigateByUrl(menu?.getAttribute('href') ?? '');
    const painel = tela.querySelector('app-tarefas');
    await vi.waitFor(() =>
      expect(painel?.textContent).toContain(chamado.titulo),
    );
    const botoes = () => [...(painel?.querySelectorAll('button') ?? [])];
    botoes()
      .find((el) => el.textContent?.trim() === 'Chamados')
      ?.click();
    await harness.fixture.whenStable();
    await vi.waitFor(() =>
      expect(
        painel?.querySelector('button.list-group-item')?.textContent,
      ).toContain(chamado.titulo),
    );
    expect(
      [...(painel?.querySelectorAll('button.list-group-item') ?? [])].some(
        (el) => el.textContent?.includes(tarefa.titulo),
      ),
    ).toBe(false);
    botoes()
      .find((el) => el.textContent?.trim() === 'Tarefas')
      ?.click();
    await vi.waitFor(() =>
      expect(
        painel?.querySelector('button.list-group-item')?.textContent,
      ).toContain(tarefa.titulo),
    );
    botoes()
      .find(
        (el) =>
          el.matches('.list-group-item') &&
          el.textContent?.includes(tarefa.titulo),
      )
      ?.click();
    await vi.waitFor(() =>
      expect(painel?.textContent).toContain(
        'Detalhes das notas fiscais do mês',
      ),
    );
    botoes()
      .find((el) => el.textContent?.trim() === 'Voltar à lista')
      ?.click();
    await harness.fixture.whenStable();
    const escopo = painel?.querySelector('select');
    if (!escopo) throw new Error('Seletor de tarefas ausente.');
    escopo.selectedIndex = 0;
    escopo.dispatchEvent(new Event('change'));
    await vi.waitFor(() =>
      expect(painel?.querySelector('fieldset')?.disabled).toBe(false),
    );
    await vi.waitFor(() =>
      expect(painel?.textContent).not.toContain(chamado.titulo),
    );
    botoes()
      .find((el) => el.textContent?.trim() === 'Nova solicitação')
      ?.click();
    await vi.waitFor(() =>
      expect(painel?.querySelector('form [name="assunto"]')).not.toBeNull(),
    );
    expect(painel?.textContent).toContain('Solicitação pessoal');

    const form = painel?.querySelector('form');
    if (!form) throw new Error('Formulário de solicitação ausente.');
    const empresa = form.querySelector<HTMLSelectElement>(
      '[name="empresaChamado"]',
    );
    if (!empresa) throw new Error('Destino da solicitação ausente.');
    empresa.selectedIndex = 1;
    empresa.dispatchEvent(new Event('change'));
    for (const [campo, valor] of [
      ['assunto', 'Conferir guia'],
      ['descricao', 'Preciso de ajuda com a guia.'],
    ]) {
      const input = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        `[name="${campo}"]`,
      );
      if (!input) throw new Error(`Campo ${campo} ausente.`);
      input.value = valor;
      input.dispatchEvent(new Event('input'));
    }
    await harness.fixture.whenStable();
    form.querySelector<HTMLButtonElement>('button.btn-primary')?.click();
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Solicitação aberta.'),
    );
    expect(TestBed.inject(TarefasApi).enviar).toHaveBeenCalledWith(
      'chamados',
      expect.objectContaining({ empresa: 1, titulo: 'Conferir guia' }),
    );
  });

  it('exibe o erro de carregamento quando a conta não pode ser consultada', async () => {
    const { get, tela } = await abrirDashboard(null);

    expect(
      tela.querySelector('app-dashboard [role="alert"]')?.textContent,
    ).toContain('Não foi possível carregar o dashboard.');
    expect(get).not.toHaveBeenCalled();
  });
});
