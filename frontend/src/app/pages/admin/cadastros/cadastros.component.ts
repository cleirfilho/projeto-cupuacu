import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import {
  CadastroService,
  Empresa,
  mensagemCadastro,
  PapelEmpresa,
  ResultadoConvite,
  Usuario,
} from '../../cadastro/cadastro.service';
import { CampoCadastroComponent } from '../../cadastro/campo-cadastro.component';
import { EmpresaFormComponent } from '../../cadastro/empresa-form.component';
import { empresaForm, texto } from '../../cadastro/formulario';

@Component({
  selector: 'app-cadastros-painel',
  imports: [
    RouterLink,
    ReactiveFormsModule,
    CampoCadastroComponent,
    EmpresaFormComponent,
  ],
  templateUrl: './cadastros.component.html',
})
export class CadastrosComponent {
  private readonly api = inject(CadastroService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly empresas = signal<Empresa[]>([]);
  protected readonly usuarios = signal<Usuario[]>([]);
  protected readonly conta = signal<number | null>(null);
  protected readonly erro = signal('');
  protected readonly aviso = signal('');
  protected readonly carregando = signal(true);
  protected readonly enviando = signal(false);
  protected readonly resultado = signal<ResultadoConvite | null>(null);
  protected readonly editar = signal<Usuario | null>(null);
  protected readonly novoUsuario = this.fb.nonNullable.control(true);
  protected readonly novaEmpresa = this.fb.nonNullable.control(true);
  protected readonly usuarioId = this.fb.nonNullable.control(0);
  protected readonly empresaId = this.fb.nonNullable.control(0);
  protected readonly papel =
    this.fb.nonNullable.control<PapelEmpresa>('ADMINISTRADOR');
  protected readonly filtro = signal('');
  protected readonly usuariosFiltrados = computed(() => {
    const filtro = this.filtro().trim().toLowerCase();
    return this.usuarios().filter((usuario) =>
      [usuario.nome, usuario.email].some((texto) =>
        texto?.toLowerCase().includes(filtro),
      ),
    );
  });
  protected readonly usuarioForm = this.fb.nonNullable.group({
    nome: ['', texto(160, 3)],
    email: [
      '',
      [Validators.required, Validators.email, Validators.maxLength(254)],
    ],
  });
  protected readonly editarUsuarioForm = this.fb.nonNullable.group({
    nome: ['', texto(160, 3)],
    email: [
      '',
      [Validators.required, Validators.email, Validators.maxLength(254)],
    ],
    ativo: [true],
  });
  protected readonly empresaForm = empresaForm(this.fb);

  constructor() {
    forkJoin({
      conta: this.api.conta(),
      usuarios: this.api.usuarios(),
      empresas: this.api.empresas(),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.carregando.set(false)),
      )
      .subscribe({
        next: ({ conta, usuarios, empresas }) => {
          this.conta.set(conta.id);
          this.usuarios.set(usuarios);
          this.empresas.set(empresas);
        },
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  protected cadastrar(event: SubmitEvent) {
    event.preventDefault();
    if (this.enviando()) return;
    this.erro.set('');
    this.aviso.set('');
    this.resultado.set(null);
    const novoUsuario = this.novoUsuario.value;
    const novaEmpresa = this.novaEmpresa.value;
    if (novoUsuario) this.usuarioForm.markAllAsTouched();
    if (novaEmpresa) this.empresaForm.markAllAsTouched();
    if (
      (novoUsuario && this.usuarioForm.invalid) ||
      (novaEmpresa && this.empresaForm.invalid)
    )
      return;
    if (
      (!novoUsuario && !this.usuarioId.value) ||
      (!novaEmpresa && !this.empresaId.value)
    ) {
      this.erro.set('Selecione o usuário e a empresa para vincular.');
      return;
    }

    this.enviando.set(true);
    this.api
      .cadastrarNoPainel({
        usuario: novoUsuario ? this.usuarioForm.getRawValue() : undefined,
        usuarioId: novoUsuario ? undefined : this.usuarioId.value,
        empresa: novaEmpresa ? this.empresaForm.getRawValue() : undefined,
        empresaId: novaEmpresa ? undefined : this.empresaId.value,
        papel: this.papel.value,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.enviando.set(false)),
      )
      .subscribe({
        next: (resultado) => {
          this.resultado.set(resultado);
          this.usuarioForm.reset();
          this.empresaForm.reset();
          this.usuarioId.reset();
          this.empresaId.reset();
          this.recarregar();
        },
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  protected iniciarEdicao(usuario: Usuario) {
    this.editar.set(usuario);
    this.editarUsuarioForm.reset({
      nome: usuario.nome ?? '',
      email: usuario.email,
      ativo: usuario.ativo,
    });
    if (usuario.pendente || usuario.id === this.conta())
      this.editarUsuarioForm.controls.ativo.disable();
    else this.editarUsuarioForm.controls.ativo.enable();
    if (usuario.pendente) this.editarUsuarioForm.controls.email.disable();
    else this.editarUsuarioForm.controls.email.enable();
  }

  protected salvarUsuario(event: SubmitEvent) {
    event.preventDefault();
    const usuario = this.editar();
    this.editarUsuarioForm.markAllAsTouched();
    if (!usuario || this.editarUsuarioForm.invalid || this.enviando()) return;
    this.enviando.set(true);
    this.erro.set('');
    this.aviso.set('');
    const { nome, email, ativo } = this.editarUsuarioForm.value;
    this.api
      .atualizarUsuario(usuario.id, {
        nome: nome?.trim() === usuario.nome?.trim() ? undefined : nome,
        email: email?.trim() === usuario.email.trim() ? undefined : email,
        ativo: ativo === usuario.ativo ? undefined : ativo,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.enviando.set(false)),
      )
      .subscribe({
        next: () => {
          this.editar.set(null);
          this.aviso.set('Usuário atualizado.');
          this.recarregar();
        },
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  protected filtrar(event: Event) {
    this.filtro.set((event.target as HTMLInputElement).value);
  }

  private recarregar() {
    forkJoin({ usuarios: this.api.usuarios(), empresas: this.api.empresas() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ usuarios, empresas }) => {
          this.usuarios.set(usuarios);
          this.empresas.set(empresas);
        },
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }
}
