import {
  afterNextRender,
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule, NgForm } from '@angular/forms';
import {
  ActivatedRoute,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { HotToastService } from '@ngxpert/hot-toast';
import { firstValueFrom } from 'rxjs';
import { CadastroService, Empresa } from '../cadastro/cadastro.service';
import {
  Aviso,
  carregarArquivos,
  chamadoEmAndamento,
  Config,
  Detalhe,
  Item,
  Modelo,
  TarefasApi,
  tarefaPendenteDeEnvio,
} from './tarefas.api';
import { ObrigacaoComponent, mensagem } from './obrigacao.component';
const periodos = ['Semanal', 'Mensal', 'Anual', 'Avulsa'];
@Component({
  selector: 'app-tarefas',
  imports: [
    FormsModule,
    RouterLink,
    RouterLinkActive,
    DatePipe,
    ObrigacaoComponent,
  ],
  templateUrl: './tarefas.component.html',
})
export class TarefasComponent {
  private api = inject(TarefasApi);
  private cadastro = inject(CadastroService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private cd = inject(ChangeDetectorRef);
  private readonly toast = inject(HotToastService);
  private tituloLista =
    viewChild<ElementRef<HTMLHeadingElement>>('tituloLista');
  tela: string = this.route.snapshot.data['tela'] ?? 'Painel';
  config?: Config;
  admin = false;
  empresas: Empresa[] = [];
  empresa: number | null = 0;
  usuarioId = 0;
  itens: Item[] = [];
  avisos: Aviso[] = [];
  modelos: Modelo[] = [];
  detalhe?: Detalhe;
  modelo?: Modelo;
  erro = signal('');
  ocupado = signal(false);
  formulario = false;
  central = false;
  busca = '';
  status = '';
  periodicidade = '';
  categoria = '';
  prioridade = '';
  responsavel = 0;
  inicio = '';
  fim = '';
  ordem = 'Recentes';
  pagina = 1;
  tipo = '';
  card = '';
  acao = '';
  texto = '';
  novoPrazo = '';
  orientacoes = '';
  atribuido = 0;
  novaPrioridade = 'Normal';
  assunto = '';
  descricao = '';
  empresaChamado: number | null = null;
  cat = '';
  readonly periodos = periodos;
  readonly prioridades = ['Baixa', 'Normal', 'Alta', 'Urgente'];
  readonly titulos = [
    'Tarefas semanais',
    'Tarefas mensais',
    'Tarefas anuais',
    'Tarefas avulsas',
    'Tarefas atrasadas',
    'Solicitações em andamento',
    'Solicitações respondidas',
    'Solicitações aguardando minha resposta',
  ];
  constructor() {
    afterNextRender(
      () =>
        void this.executar(async () => {
          const [cfg, lista, conta] = await Promise.all([
            this.api.get<Config>('config'),
            firstValueFrom(this.cadastro.empresas()),
            firstValueFrom(this.cadastro.conta()),
          ]);
          this.config = cfg;
          this.admin = conta.role === 'ADMIN';
          this.usuarioId = conta.id;
          this.empresas = lista.filter((e) => e.ativa);
          if (this.tela === 'Painel') {
            if (this.route.snapshot.queryParamMap.get('escopo') === 'pessoal') {
              this.empresa = null;
            } else if (!this.admin) {
              this.empresa = this.empresas[0]?.id ?? null;
            }
          }
          this.cat = cfg.categorias[0];
          await this.atualizar();
          const token = this.route.snapshot.queryParamMap.get('aviso');
          const id = this.route.snapshot.queryParamMap.get('item');
          if (token) {
            const d = await this.api.get<{ id: number }>(
              'avisos/' + encodeURIComponent(token),
            );
            await this.abrir(d.id);
          } else if (id) await this.abrir(Number(id));
        }),
    );
  }
  async executar(fn: () => Promise<void>, sucesso?: string) {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.erro.set('');
    try {
      await fn();
      if (sucesso) this.toast.success(sucesso);
    } catch (e) {
      const aviso = this.route.snapshot.queryParamMap.get('aviso');
      if (
        e instanceof HttpErrorResponse &&
        e.status === 401 &&
        aviso &&
        /^[a-f0-9]{48}$/.test(aviso)
      ) {
        await this.router.navigate(['/login'], {
          queryParams: { aviso },
          replaceUrl: true,
        });
        return;
      }
      if (sucesso) this.toast.error(mensagem(e));
      else this.erro.set(mensagem(e));
    } finally {
      this.ocupado.set(false);
      this.cd.markForCheck();
    }
  }
  async atualizar() {
    this.detalhe = undefined;
    this.formulario = false;
    this.modelo = undefined;
    this.pagina = 1;
    this.avisos = await this.api.get('avisos');
    if (this.tela === 'Modelos recorrentes') {
      this.modelos = await this.api.get('modelos');
      return;
    }
    this.itens = await this.api.get(
      this.empresa === null
        ? 'itens/pessoais'
        : 'itens' + (this.empresa ? '?empresa=' + this.empresa : ''),
    );
  }
  trocar() {
    this.itens = [];
    this.card = '';
    this.resetar();
    void this.executar(() => this.atualizar());
  }
  resetar() {
    this.busca =
      this.status =
      this.periodicidade =
      this.categoria =
      this.prioridade =
      this.inicio =
      this.fim =
      this.tipo =
        '';
    this.responsavel = 0;
    this.pagina = 1;
  }
  escolher(card: string) {
    this.resetar();
    this.card = card;
    this.detalhe = undefined;
    this.formulario = false;
    this.tituloLista()?.nativeElement.focus();
  }
  filtrarTipo(tipo: string) {
    this.resetar();
    this.card = '';
    this.tipo = tipo;
  }
  corresponde(i: Item, card: string) {
    const indice = this.titulos.indexOf(card);
    if (indice < 0) return true;
    if (indice < 4)
      return tarefaPendenteDeEnvio(i) && i.periodicidade === periodos[indice];
    if (indice === 4)
      return tarefaPendenteDeEnvio(i) && i.prazo < (this.config?.hoje ?? '');
    if (i.tipo !== 'Chamado') return false;
    return indice === 5
      ? chamadoEmAndamento(i)
      : indice === 6
        ? !!i.respondida
        : i.status === 'Aguardando cliente';
  }
  total(card: string) {
    return this.itens.filter((i) => this.corresponde(i, card)).length;
  }
  get proximos() {
    const hoje = this.config?.hoje ?? '';
    return this.itens
      .filter((i) => tarefaPendenteDeEnvio(i) && i.prazo >= hoje)
      .sort((a, b) => a.prazo.localeCompare(b.prazo))
      .slice(0, 5);
  }
  get naoLidas() {
    return this.avisos.filter((a) => !a.lida).length;
  }
  get filtrados() {
    const tipo =
      this.tela === 'Tarefas publicadas'
        ? 'Tarefa'
        : this.tela === 'Chamados recebidos'
          ? 'Chamado'
          : this.tipo;
    return this.itens
      .filter((i) => {
        const data = i.prazo || i.criado.slice(0, 10);
        return (
          (!tipo || tipo === i.tipo) &&
          this.corresponde(i, this.card) &&
          (!this.status || this.status === i.status) &&
          (!this.periodicidade || this.periodicidade === i.periodicidade) &&
          (!this.categoria || i.categoria === this.categoria) &&
          (!this.prioridade || i.prioridade === this.prioridade) &&
          (!this.responsavel || this.responsavel === i.responsavel) &&
          (!this.inicio || data >= this.inicio) &&
          (!this.fim || data <= this.fim) &&
          (i.titulo + ' ' + i.descricao)
            .toLocaleLowerCase()
            .includes(this.busca.trim().toLocaleLowerCase())
        );
      })
      .sort((a, b) => {
        if (this.card === this.titulos[6] && a.novaResposta !== b.novaResposta)
          return b.novaResposta - a.novaResposta;
        return this.ordem === 'Vencimento'
          ? (a.prazo || '9999').localeCompare(b.prazo || '9999')
          : this.ordem === 'Título'
            ? a.titulo.localeCompare(b.titulo)
            : b.id - a.id;
      });
  }
  get estados() {
    const itens = this.tipo
      ? this.itens.filter((item) => item.tipo === this.tipo)
      : this.itens;
    return [...new Set(itens.map((item) => item.status))];
  }
  get acoes() {
    const i = this.detalhe;
    if (!i) return [];
    if (i.tipo === 'Tarefa') {
      if (!this.admin) return tarefaPendenteDeEnvio(i) ? ['Enviar'] : [];
      if (['Concluída', 'Cancelada'].includes(i.status)) return [];
      return [
        ...(i.destinatario === this.usuarioId && tarefaPendenteDeEnvio(i)
          ? ['Enviar']
          : []),
        ...(i.status === 'Rascunho'
          ? ['Publicar']
          : i.status === 'Enviada para análise'
            ? ['Complementar', 'Concluir']
            : []),
        'Editar',
        'Cancelar',
      ];
    }
    if (i.status === 'Encerrado') return [];
    if (i.status === 'Resolvido')
      return this.admin ? ['Encerrar'] : ['Reabrir'];
    return this.admin
      ? [
          'Assumir',
          'Atribuir',
          'Responder',
          'Pedir informações',
          'Priorizar',
          'Resolver',
        ]
      : ['Adicionar informação'];
  }
  async abrir(id: number) {
    const detalhe = await this.api.get<Detalhe>('itens/' + id);
    if (this.tela === 'Painel' && this.ajustarEscopo(detalhe.empresa)) {
      await this.atualizar();
    }
    this.detalhe = detalhe;
    this.formulario = false;
    this.central = false;
    this.texto = '';
    this.acao = this.acoes[0] ?? '';
    this.novoPrazo = detalhe.prazo;
    this.atribuido = detalhe.responsavel ?? 0;
    this.orientacoes = detalhe.instrucoes;
    await this.api.enviar('itens/' + id + '/leitura', {});
    this.avisos = await this.api.get('avisos');
    const i = this.itens.find((i) => i.id === id);
    if (i) i.novaResposta = 0;
  }
  ver(id: number) {
    void this.executar(() => this.abrir(id));
  }
  voltar() {
    this.detalhe = undefined;
    if (
      this.route.snapshot.queryParamMap.has('aviso') ||
      this.route.snapshot.queryParamMap.has('item')
    )
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { aviso: null, item: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
  }
  private ajustarEscopo(empresa: number | null) {
    if (this.empresa === 0 || this.empresa === empresa) return false;
    this.empresa = empresa;
    this.card = '';
    this.resetar();
    return true;
  }
  recarregar() {
    window.location.reload();
  }
  novo(modelo?: Modelo) {
    if (this.tela === 'Painel') {
      this.empresaChamado =
        this.empresa === 0 ? (this.empresas[0]?.id ?? null) : this.empresa;
    }
    this.modelo = modelo;
    this.formulario = true;
    this.central = false;
    this.detalhe = undefined;
  }
  salvo() {
    this.toast.success('Registro salvo.');
    void this.executar(() => this.atualizar());
  }
  mudarEstado(id: number, estado: string) {
    void this.executar(async () => {
      await this.api.enviar('modelos/' + id, { estado }, 'PATCH');
      await this.atualizar();
    }, 'Estado do modelo atualizado.');
  }
  enviarChamado(form: NgForm, file: HTMLInputElement) {
    const titulo = this.assunto.trim();
    const descricao = this.descricao.trim();
    if (form.invalid || !titulo || !descricao) {
      this.toast.error('Confira o assunto e a descrição da solicitação.');
      return;
    }
    void this.executar(async () => {
      const empresa = this.empresaChamado;
      const { id } = await this.api.enviar<{ id: number }>('chamados', {
        empresa,
        categoria: this.cat,
        titulo,
        descricao,
        arquivos: await carregarArquivos(file),
      });
      this.assunto = this.descricao = '';
      this.ajustarEscopo(empresa);
      await this.atualizar();
      await this.abrir(id);
    }, 'Solicitação aberta.');
  }
  aplicar(file: HTMLInputElement) {
    const id = this.detalhe?.id;
    if (!id) return;
    void this.executar(async () => {
      await this.api.enviar('itens/' + id + '/acoes', {
        acao: this.acao,
        texto: this.texto,
        arquivos: await carregarArquivos(file),
        responsavel:
          ['Atribuir', 'Editar'].includes(this.acao) && this.atribuido
            ? this.atribuido
            : undefined,
        prioridade: this.acao === 'Priorizar' ? this.novaPrioridade : undefined,
        prazo: this.acao === 'Editar' ? this.novoPrazo : undefined,
        instrucoes: this.acao === 'Editar' ? this.orientacoes : undefined,
      });
      file.value = '';
      await this.atualizar();
      await this.abrir(id);
    }, 'Histórico atualizado.');
  }
  baixar(id: number, nome: string) {
    const item = this.detalhe?.id;
    if (item) void this.executar(() => this.api.baixar(item, id, nome));
  }
  push(revogar: boolean) {
    void this.executar(
      () => this.api.push(this.config?.push ?? '', revogar),
      revogar
        ? 'Dispositivo removido.'
        : 'Notificações ativadas neste dispositivo.',
    );
  }
}
