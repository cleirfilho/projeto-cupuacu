import { Component, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, forkJoin, map, Observable, switchMap, tap } from 'rxjs';
import {
  CadastroService,
  Empresa,
  mensagemCadastro,
  PapelEmpresa,
  ResultadoConvite,
  Vinculo,
} from '../../cadastro/cadastro.service';
import { CampoCadastroComponent } from '../../cadastro/campo-cadastro.component';
import { EmpresaFormComponent } from '../../cadastro/empresa-form.component';
import { empresaForm, texto } from '../../cadastro/formulario';

@Component({
  selector: 'app-empresa',
  imports: [
    RouterLink,
    ReactiveFormsModule,
    CampoCadastroComponent,
    EmpresaFormComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './empresa.component.html',
})
export class EmpresaComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CadastroService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly empresa = signal<Empresa | null>(null);
  protected readonly vinculos = signal<Vinculo[]>([]);
  protected readonly conta = signal<{
    id: number;
    role: 'ADMIN' | 'USUARIO';
  } | null>(null);
  protected readonly carregando = signal(true);
  protected readonly enviando = signal(false);
  protected readonly erro = signal('');
  protected readonly aviso = signal('');
  protected readonly falhaEnvio = signal(false);
  protected readonly empresaForm = empresaForm(this.fb);
  protected readonly ativa = this.fb.nonNullable.control(true);
  protected readonly conviteForm = this.fb.nonNullable.group({
    nome: ['', texto(160, 3)],
    email: [
      '',
      [Validators.required, Validators.email, Validators.maxLength(254)],
    ],
    papel: this.fb.nonNullable.control<PapelEmpresa>('MEMBRO'),
  });

  constructor() {
    this.route.paramMap
      .pipe(
        tap(() => {
          this.carregando.set(true);
          this.empresa.set(null);
          this.vinculos.set([]);
          this.erro.set('');
          this.aviso.set('');
        }),
        switchMap((params) =>
          forkJoin({
            conta: this.api.conta(),
            empresa: this.api.empresa(Number(params.get('id'))),
          }).pipe(finalize(() => this.carregando.set(false))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ conta, empresa }) => {
          this.conta.set(conta);
          this.empresa.set(empresa);
          this.ativa.setValue(empresa.ativa);
          this.empresaForm.reset({
            cnpj: empresa.cnpj,
            razaoSocial: empresa.razaoSocial,
            nomeFantasia: empresa.nomeFantasia ?? '',
            email: empresa.email ?? '',
            telefone: empresa.telefone ?? '',
            endereco: empresa.endereco,
          });
          this.empresaForm.controls.cnpj.disable();
          if (empresa.podeAdministrar) this.carregarVinculos(empresa.id);
        },
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  protected salvarEmpresa(event: SubmitEvent, empresa: Empresa) {
    event.preventDefault();
    this.empresaForm.markAllAsTouched();
    if (this.empresaForm.invalid) return;
    const { razaoSocial, nomeFantasia, email, telefone, endereco } =
      this.empresaForm.getRawValue();
    const ativa = this.conta()?.role === 'ADMIN' ? this.ativa.value : undefined;
    const alteracao = this.api
      .atualizarEmpresa(empresa.id, {
        razaoSocial,
        nomeFantasia: nomeFantasia.trim() || null,
        email: email.trim() || null,
        telefone: telefone.trim() || null,
        endereco,
        ativa,
      })
      .pipe(switchMap(() => this.api.empresa(empresa.id)));
    this.executar(alteracao, (atualizada) => {
      this.empresa.set(atualizada);
      this.aviso.set('Empresa atualizada.');
    });
  }

  protected convidar(event: SubmitEvent, empresaId: number) {
    event.preventDefault();
    this.conviteForm.markAllAsTouched();
    if (this.conviteForm.invalid) return;
    this.executar(
      this.api.convidar(empresaId, this.conviteForm.getRawValue()),
      (resultado) => {
        this.conviteForm.reset();
        this.mostrarResultado(resultado);
      },
    );
  }

  protected reenviar(empresaId: number, vinculoId: number) {
    this.executar(this.api.reenviar(empresaId, vinculoId), (resultado) =>
      this.mostrarResultado(resultado),
    );
  }

  protected alterarPapel(empresaId: number, vinculo: Vinculo, event: Event) {
    const seletor = event.target as HTMLSelectElement;
    const papel = seletor.value as PapelEmpresa;
    seletor.value = vinculo.papel;
    this.executar(
      this.api
        .atualizarVinculo(empresaId, vinculo.id, { papel })
        .pipe(map(() => 'Papel atualizado.')),
      (mensagem) => {
        this.aviso.set(mensagem);
        this.carregarVinculos(empresaId);
      },
    );
  }

  protected alternarStatus(empresaId: number, vinculo: Vinculo) {
    const status = vinculo.status === 'INATIVO' ? 'ATIVO' : 'INATIVO';
    this.executar(
      this.api.atualizarVinculo(empresaId, vinculo.id, { status }),
      () => {
        this.aviso.set('Vínculo atualizado.');
        this.carregarVinculos(empresaId);
      },
    );
  }

  protected podeAlterar(vinculo: Vinculo) {
    return (
      this.conta()?.role === 'ADMIN' || this.conta()?.id !== vinculo.usuario.id
    );
  }

  private mostrarResultado(resultado: ResultadoConvite) {
    this.falhaEnvio.set(resultado.conviteEnviado === false);
    this.aviso.set(
      resultado.conviteEnviado
        ? 'Convite enviado por e-mail.'
        : 'Vínculo salvo. O envio por e-mail falhou. Use Reenviar convite para tentar novamente.',
    );
    this.carregarVinculos(resultado.empresaId);
  }

  private carregarVinculos(empresaId: number) {
    this.api
      .vinculos(empresaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (vinculos) => {
          if (this.empresa()?.id === empresaId) this.vinculos.set(vinculos);
        },
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  private executar<T>(
    operacao: Observable<T>,
    sucesso: (resultado: T) => void,
  ) {
    if (this.enviando()) return;
    this.enviando.set(true);
    this.erro.set('');
    this.aviso.set('');
    this.falhaEnvio.set(false);
    operacao
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.enviando.set(false)),
      )
      .subscribe({
        next: sucesso,
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }
}
