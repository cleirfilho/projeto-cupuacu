import {
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { Observable, finalize, forkJoin } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { AcessoFormComponent } from '../../cadastro/acesso-form.component';
import {
  CadastroService,
  Empresa,
  EmpresaVinculada,
  mensagemCadastro,
  PapelEmpresa,
  ResultadoConvite,
  UsuarioDetalhes,
  UsuarioPainel,
} from '../../cadastro/cadastro.service';
import { CampoCadastroComponent } from '../../cadastro/campo-cadastro.component';
import { EmpresaFormComponent } from '../../cadastro/empresa-form.component';
import { EnderecoComponent } from '../../cadastro/endereco.component';
import {
  acessoForm,
  empresaForm,
  enderecoForm,
  semMascara,
  texto,
  validarMascara,
} from '../../cadastro/formulario';

@Component({
  selector: 'app-cadastros-painel',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    ReactiveFormsModule,
    AcessoFormComponent,
    CampoCadastroComponent,
    EmpresaFormComponent,
    EnderecoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './cadastros.component.html',
})
export class CadastrosComponent {
  private readonly api = inject(CadastroService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly modal = inject(NgbModal);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private dialogo?: NgbModalRef;

  protected readonly usuarios = signal<UsuarioPainel[]>([]);
  protected readonly empresas = signal<Empresa[]>([]);
  protected readonly vinculos = signal<EmpresaVinculada[]>([]);
  protected readonly conta = signal<number | null>(null);
  protected readonly selecionado = signal<UsuarioPainel | null>(null);
  protected readonly detalhes = signal<UsuarioDetalhes | null>(null);
  protected readonly carregando = signal(true);
  protected readonly enviando = signal(false);
  protected readonly erro = signal('');
  protected readonly aviso = signal('');
  protected readonly erroAcao = signal('');
  protected readonly avisoAcao = signal('');
  protected readonly resultado = signal<ResultadoConvite | null>(null);
  protected readonly modoEmpresa = signal<'nova' | 'existente' | null>(null);
  protected readonly definirSenhaNoConvite = signal(false);
  protected readonly empresasDisponiveis = computed(() =>
    this.empresas().filter(
      (empresa) =>
        !this.vinculos().some((vinculo) => vinculo.empresa.id === empresa.id),
    ),
  );
  protected readonly filtro = this.fb.nonNullable.control('');
  protected readonly pesquisa = signal('');
  protected readonly usuariosFiltrados = computed(() => {
    const filtro = this.pesquisa();
    return this.usuarios().filter((usuario) =>
      [usuario.nome, usuario.email].some((valor) =>
        valor?.toLowerCase().includes(filtro),
      ),
    );
  });
  protected readonly papeis = {
    ADMINISTRADOR: 'Administrador da empresa',
    MEMBRO: 'Membro',
  };
  protected readonly statusVinculos = {
    ATIVO: 'Ativo',
    PENDENTE: 'Pendente',
    INATIVO: 'Removido',
  };

  protected readonly novoUsuarioForm = this.fb.nonNullable.group({
    nome: ['', texto(160, 3)],
    email: [
      '',
      [Validators.required, Validators.email, Validators.maxLength(254)],
    ],
  });
  protected readonly usuarioForm = this.fb.nonNullable.group({
    nome: ['', texto(180)],
    email: ['', texto(254)],
    inscricao: [''],
    nomeFantasia: ['', Validators.maxLength(180)],
    telefone: ['', validarMascara('telefone', /^\d{10,11}$/)],
    celular: ['', validarMascara('telefone', /^\d{10,11}$/)],
    ativo: [true],
    role: this.fb.nonNullable.control<UsuarioPainel['role']>('USUARIO'),
    endereco: enderecoForm(this.fb),
  });
  protected readonly temEndereco = this.fb.nonNullable.control(false);
  protected readonly novaSenhaForm = acessoForm(this.fb);
  protected readonly empresaForm = empresaForm(this.fb);
  protected readonly empresaId = this.fb.nonNullable.control(0);
  protected readonly papel =
    this.fb.nonNullable.control<PapelEmpresa>('MEMBRO');

  constructor() {
    this.filtro.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((valor) => this.pesquisa.set(valor.trim().toLowerCase()));
    forkJoin({ conta: this.api.conta(), usuarios: this.api.usuarios() })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.carregando.set(false)),
      )
      .subscribe({
        next: ({ conta, usuarios }) => {
          this.conta.set(conta.id);
          this.usuarios.set(usuarios);
        },
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  protected abrirNovoUsuario(template: TemplateRef<unknown>) {
    this.novoUsuarioForm.reset();
    this.definirSenhaNoConvite.set(false);
    this.vinculos.set([]);
    this.iniciarVinculo('nova');
    this.abrir(template, 'novo-usuario-titulo');
    this.limparSenhaAoFechar();
    this.executar(this.api.empresas(), (empresas) =>
      this.empresas.set(empresas),
    );
  }

  protected abrirEdicao(
    template: TemplateRef<unknown>,
    usuario: UsuarioPainel,
  ) {
    this.selecionado.set(usuario);
    this.detalhes.set(null);
    this.abrir(template, 'editar-usuario-titulo');
    this.executar(this.api.usuario(usuario.id), (dados) => {
      const juridica = dados.tipoPessoa === 'JURIDICA';
      this.usuarioForm.reset({
        nome: (juridica ? dados.razaoSocial : dados.nome) ?? '',
        email: dados.email,
        inscricao: (juridica ? dados.cnpj : dados.cpf) ?? '',
        nomeFantasia: dados.nomeFantasia ?? '',
        telefone: dados.telefone ?? '',
        celular: dados.celular ?? '',
        ativo: dados.ativo,
        role: dados.role,
        endereco: dados.endereco ?? undefined,
      });
      this.temEndereco.reset(Boolean(dados.endereco));
      const controles = this.usuarioForm.controls;
      controles.inscricao.setValidators(
        validarMascara(juridica ? 'cnpj' : 'cpf'),
      );
      controles.inscricao.updateValueAndValidity();
      this.definirEdicao(controles.email, !usuario.pendente);
      this.definirEdicao(
        controles.ativo,
        !usuario.pendente && usuario.id !== this.conta(),
      );
      this.definirEdicao(
        controles.role,
        !usuario.pendente && usuario.id !== this.conta(),
      );
      this.detalhes.set(dados);
    });
  }

  protected salvarUsuario(event: SubmitEvent) {
    event.preventDefault();
    const dados = this.detalhes();
    if (!dados || this.enviando()) return;
    const controles = this.usuarioForm.controls;
    this.usuarioForm.markAllAsTouched();
    const alterados = [
      controles.nome,
      controles.email,
      controles.inscricao,
      controles.nomeFantasia,
      controles.telefone,
      controles.celular,
    ];
    const enderecoAlterado = this.temEndereco.dirty || controles.endereco.dirty;
    if (
      alterados.some((controle) => controle.dirty && controle.invalid) ||
      (enderecoAlterado && this.temEndereco.value && controles.endereco.invalid)
    )
      return;
    const {
      nome,
      email,
      inscricao,
      nomeFantasia,
      telefone,
      celular,
      ativo,
      role,
      endereco,
    } = this.usuarioForm.getRawValue();
    const juridica = dados.tipoPessoa === 'JURIDICA';
    const podeAlterarConta = controles.ativo.enabled;
    const emailAlterado =
      controles.email.enabled && email.trim() !== dados.email.trim();
    this.executar(
      this.api.atualizarUsuario(dados.id, {
        nome: !juridica && controles.nome.dirty ? nome.trim() : undefined,
        razaoSocial: juridica && controles.nome.dirty ? nome.trim() : undefined,
        nomeFantasia:
          juridica && controles.nomeFantasia.dirty
            ? nomeFantasia.trim() || null
            : undefined,
        email: emailAlterado ? email.trim() : undefined,
        cpf:
          !juridica && controles.inscricao.dirty
            ? semMascara(inscricao, 'cpf') || null
            : undefined,
        cnpj:
          juridica && controles.inscricao.dirty
            ? semMascara(inscricao, 'cnpj') || null
            : undefined,
        telefone: controles.telefone.dirty
          ? semMascara(telefone, 'telefone') || null
          : undefined,
        celular: controles.celular.dirty
          ? semMascara(celular, 'telefone') || null
          : undefined,
        ativo: podeAlterarConta && ativo !== dados.ativo ? ativo : undefined,
        role: podeAlterarConta && role !== dados.role ? role : undefined,
        endereco: enderecoAlterado
          ? this.temEndereco.value
            ? endereco
            : null
          : undefined,
      }),
      () => {
        this.dialogo?.close();
        if (emailAlterado && dados.id === this.conta()) {
          this.auth.logout();
          void this.router.navigate(['/login']);
        } else {
          this.aviso.set('Usuário atualizado.');
          this.recarregarUsuarios();
        }
      },
    );
  }

  protected abrirEmpresas(
    template: TemplateRef<unknown>,
    usuario: UsuarioPainel,
  ) {
    this.selecionado.set(usuario);
    this.vinculos.set([]);
    this.modoEmpresa.set(null);
    this.abrir(template, 'usuario-empresas-titulo');
    this.executar(
      forkJoin({
        empresas: this.api.empresas(),
        vinculos: this.api.empresasDoUsuario(usuario.id),
      }),
      ({ empresas, vinculos }) => {
        this.empresas.set(empresas);
        this.vinculos.set(vinculos);
      },
    );
  }

  protected abrirRedefinicao(
    template: TemplateRef<unknown>,
    usuario: UsuarioPainel,
  ) {
    this.selecionado.set(usuario);
    this.abrir(template, 'redefinir-senha-titulo');
    this.limparSenhaAoFechar();
  }

  protected redefinirSenha(event: SubmitEvent, usuario: UsuarioPainel) {
    event.preventDefault();
    this.novaSenhaForm.markAllAsTouched();
    if (this.novaSenhaForm.invalid) return;

    this.executar(
      this.api.atualizarUsuario(usuario.id, {
        senha: this.novaSenhaForm.controls.senha.value,
      }),
      () => {
        this.dialogo?.close();
        this.aviso.set('Senha redefinida.');
      },
    );
  }

  protected alternarSenhaNoConvite() {
    this.definirSenhaNoConvite.update((definir) => !definir);
    this.novaSenhaForm.reset();
  }

  protected iniciarVinculo(modo: 'nova' | 'existente') {
    this.modoEmpresa.set(modo);
    this.empresaId.reset();
    this.empresaForm.reset();
    this.papel.reset(modo === 'nova' ? 'ADMINISTRADOR' : 'MEMBRO');
    this.erroAcao.set('');
    this.avisoAcao.set('');
  }

  protected cadastrar(event: SubmitEvent, usuario?: UsuarioPainel) {
    event.preventDefault();
    const nova = this.modoEmpresa() === 'nova';
    const definirSenha = !usuario && this.definirSenhaNoConvite();
    if (!usuario) this.novoUsuarioForm.markAllAsTouched();
    if (nova) this.empresaForm.markAllAsTouched();
    if (definirSenha) this.novaSenhaForm.markAllAsTouched();
    if (
      (!usuario && this.novoUsuarioForm.invalid) ||
      (nova && this.empresaForm.invalid) ||
      (definirSenha && this.novaSenhaForm.invalid)
    )
      return;
    if (!nova && !this.empresaId.value) {
      this.erroAcao.set('Selecione uma empresa.');
      return;
    }

    this.executar(
      this.api.cadastrarNoPainel({
        usuario: usuario ? undefined : this.novoUsuarioForm.getRawValue(),
        usuarioId: usuario?.id,
        acesso: definirSenha ? this.novaSenhaForm.getRawValue() : undefined,
        empresa: nova ? this.empresaForm.getRawValue() : undefined,
        empresaId: nova ? undefined : this.empresaId.value,
        papel: this.papel.value,
      }),
      (resultado) => {
        if (usuario) {
          this.modoEmpresa.set(null);
          this.avisoAcao.set(this.mensagemConvite(resultado));
          this.recarregarEmpresasDoUsuario(usuario.id);
        } else {
          this.dialogo?.close();
          this.resultado.set(resultado);
          this.recarregarUsuarios();
        }
      },
    );
  }

  protected alterarPapel(
    usuario: UsuarioPainel,
    vinculo: EmpresaVinculada,
    event: Event,
  ) {
    const campo = event.target as HTMLSelectElement;
    const papel = campo.value as PapelEmpresa;
    campo.value = vinculo.papel;
    this.executar(
      this.api.atualizarVinculo(vinculo.empresa.id, vinculo.id, { papel }),
      () => {
        this.avisoAcao.set('Papel na empresa atualizado.');
        this.recarregarEmpresasDoUsuario(usuario.id);
      },
    );
  }

  protected alterarAcesso(usuario: UsuarioPainel, vinculo: EmpresaVinculada) {
    const status = vinculo.status === 'INATIVO' ? 'ATIVO' : 'INATIVO';
    this.executar(
      this.api.atualizarVinculo(vinculo.empresa.id, vinculo.id, { status }),
      () => {
        this.avisoAcao.set(
          status === 'ATIVO'
            ? 'Acesso à empresa reativado.'
            : 'Acesso à empresa removido.',
        );
        this.recarregarEmpresasDoUsuario(usuario.id);
      },
    );
  }

  protected reenviar(usuario: UsuarioPainel, vinculo: EmpresaVinculada) {
    this.executar(
      this.api.reenviar(vinculo.empresa.id, vinculo.id),
      (resultado) => {
        this.avisoAcao.set(this.mensagemConvite(resultado));
        this.recarregarEmpresasDoUsuario(usuario.id);
      },
    );
  }

  protected abrirRemocao(
    template: TemplateRef<unknown>,
    usuario: UsuarioPainel,
  ) {
    this.selecionado.set(usuario);
    this.abrir(template, 'remover-usuario-titulo');
  }

  protected remover(usuario: UsuarioPainel) {
    this.executar(this.api.removerUsuario(usuario.id), () => {
      this.dialogo?.close();
      this.usuarios.update((usuarios) =>
        usuarios.filter(({ id }) => id !== usuario.id),
      );
      this.aviso.set('Usuário removido.');
    });
  }

  protected mensagemConvite(resultado: ResultadoConvite) {
    if (resultado.conviteEnviado === null)
      return 'Empresa vinculada ao usuário.';
    return resultado.conviteEnviado
      ? 'Vínculo salvo e convite enviado por e-mail.'
      : 'Vínculo salvo. O envio do convite falhou. Use Reenviar convite.';
  }

  private definirEdicao(
    controle: { enable(): void; disable(): void },
    editar: boolean,
  ) {
    if (editar) controle.enable();
    else controle.disable();
  }

  private abrir(template: TemplateRef<unknown>, titulo: string) {
    this.erroAcao.set('');
    this.avisoAcao.set('');
    this.aviso.set('');
    this.resultado.set(null);
    this.dialogo = this.modal.open(template, {
      ariaLabelledBy: titulo,
      windowClass: 'cadastros-modal',
      size: 'lg',
      scrollable: true,
      beforeDismiss: () => !this.enviando(),
    });
  }

  private limparSenhaAoFechar() {
    const limparSenha = () => this.novaSenhaForm.reset();
    limparSenha();
    void this.dialogo?.result.then(limparSenha, limparSenha);
  }

  private executar<T>(
    operacao: Observable<T>,
    sucesso: (resultado: T) => void,
  ) {
    if (this.enviando()) return;
    this.erroAcao.set('');
    this.avisoAcao.set('');
    this.enviando.set(true);
    operacao
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.enviando.set(false)),
      )
      .subscribe({
        next: sucesso,
        error: (error: unknown) => this.erroAcao.set(mensagemCadastro(error)),
      });
  }

  private recarregarUsuarios() {
    this.api
      .usuarios()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (usuarios) => this.usuarios.set(usuarios),
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  private recarregarEmpresasDoUsuario(usuarioId: number) {
    forkJoin({
      vinculos: this.api.empresasDoUsuario(usuarioId),
      empresas: this.api.empresas(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ vinculos, empresas }) => {
          this.vinculos.set(vinculos);
          this.empresas.set(empresas);
        },
        error: (error: unknown) => this.erroAcao.set(mensagemCadastro(error)),
      });
  }
}
