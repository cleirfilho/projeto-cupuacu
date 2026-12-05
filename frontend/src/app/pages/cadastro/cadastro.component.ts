import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { BrandLogoComponent } from '../../core/brand/brand-logo.component';
import { ThemePickerComponent } from '../../core/theme/theme-picker.component';
import { AcessoFormComponent } from './acesso-form.component';
import {
  CadastroService,
  DocumentoLegal,
  documentosAtualizados,
  mensagemCadastro,
} from './cadastro.service';
import { CampoCadastroComponent } from './campo-cadastro.component';
import {
  ConfirmacaoDocumentosComponent,
  confirmacao,
  documentosForm,
  publicacaoCompleta,
} from './confirmacao-documentos.component';
import { EmpresaFormComponent } from './empresa-form.component';
import { EnderecoComponent } from './endereco.component';
import {
  acessoForm,
  empresaForm,
  enderecoForm,
  texto,
  validarMascara,
} from './formulario';

@Component({
  selector: 'app-cadastro',
  imports: [
    BrandLogoComponent,
    ReactiveFormsModule,
    RouterLink,
    ThemePickerComponent,
    CampoCadastroComponent,
    EnderecoComponent,
    EmpresaFormComponent,
    AcessoFormComponent,
    ConfirmacaoDocumentosComponent,
  ],
  templateUrl: './cadastro.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './cadastro.component.css',
})
export class CadastroComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(CadastroService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly tituloEtapa =
    viewChild<ElementRef<HTMLElement>>('tituloEtapa');

  private readonly route = inject(ActivatedRoute);
  private readonly parametros = toSignal(this.route.queryParamMap);
  protected readonly aberturaEmpresa = computed(
    () => this.parametros()?.get('origem') === 'abertura-empresa',
  );
  protected readonly etapas = computed(() => {
    const etapas = [
      { id: 'responsavel', nome: 'Responsável' },
      { id: 'endereco', nome: 'Endereço do responsável' },
      { id: 'empresa', nome: 'Empresa (opcional)' },
      { id: 'acesso', nome: 'Acesso' },
      { id: 'preferencias', nome: 'Preferências e documentos' },
    ] as const;
    return this.aberturaEmpresa()
      ? etapas.filter(({ id }) => id !== 'empresa')
      : etapas;
  });
  protected readonly etapaAtual = computed(() => this.etapas()[this.etapa()]);
  protected readonly etapa = signal(0);
  protected readonly enviando = signal(false);
  protected readonly pronto = signal(false);
  protected readonly carregandoDocumentos = signal(false);
  protected readonly documentos = signal<DocumentoLegal[]>([]);
  protected readonly publicados = computed(() =>
    publicacaoCompleta(this.documentos()),
  );
  protected readonly concluido = signal<'conta' | 'empresa' | null>(null);
  protected readonly erro = signal('');
  protected readonly erroDocumentos = signal('');
  protected readonly responsavel = this.fb.nonNullable.group({
    nome: ['', texto(160, 3)],
    email: [
      '',
      [Validators.required, Validators.email, Validators.maxLength(254)],
    ],
    cpf: ['', [Validators.required, validarMascara('cpf')]],
    celular: [
      '',
      [Validators.required, validarMascara('telefone', /^[1-9]\d9\d{8}$/)],
    ],
    telefone: ['', validarMascara('telefone', /^[1-9]\d{9}$/)],
  });
  protected readonly endereco = enderecoForm(this.fb);
  protected readonly empresa = empresaForm(this.fb);
  protected readonly acesso = acessoForm(this.fb);
  protected readonly incluirEmpresa = this.fb.nonNullable.control(false);
  protected readonly mesmoEndereco = this.fb.nonNullable.control(false);
  protected readonly preferencias = this.fb.nonNullable.group({
    comoConheceu: [''],
    detalheComoConheceu: [''],
    avisosWhatsapp: [false],
  });
  protected readonly confirmacoes = documentosForm(this.fb);

  constructor() {
    afterNextRender(() => this.pronto.set(true));
    this.carregarDocumentos();
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.etapa.set(0));
    this.mesmoEndereco.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.usarMesmoEndereco());
    this.preferencias.controls.comoConheceu.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.alterarCanal());
  }

  private usarMesmoEndereco() {
    const endereco = this.empresa.controls.endereco;
    if (this.mesmoEndereco.value) endereco.disable();
    else endereco.enable();
  }

  private alterarCanal() {
    const detalhe = this.preferencias.controls.detalheComoConheceu;
    if (this.preferencias.controls.comoConheceu.value === 'OUTRO')
      detalhe.setValidators(texto(180));
    else {
      detalhe.clearValidators();
      detalhe.reset();
    }
    detalhe.updateValueAndValidity();
  }

  protected carregarDocumentos(recarregar = false) {
    this.carregandoDocumentos.set(true);
    this.erroDocumentos.set('');
    this.api
      .documentos(recarregar)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.carregandoDocumentos.set(false)),
      )
      .subscribe({
        next: (documentos) => this.documentos.set(documentos),
        error: (error: unknown) =>
          this.erroDocumentos.set(mensagemCadastro(error)),
      });
  }

  protected voltar() {
    this.erro.set('');
    this.etapa.update((etapa) => etapa - 1);
    this.tituloEtapa()?.nativeElement.focus();
  }

  protected avancar(event: SubmitEvent) {
    event.preventDefault();
    this.erro.set('');
    const etapa = this.etapa();
    const incluirEmpresa = !this.aberturaEmpresa() && this.incluirEmpresa.value;
    const forms = {
      responsavel: this.responsavel,
      endereco: this.endereco,
      empresa: incluirEmpresa ? this.empresa : undefined,
      acesso: this.acesso,
      preferencias: this.preferencias,
    };
    const form = forms[this.etapaAtual().id];
    form?.markAllAsTouched();
    if (form?.invalid) {
      const formulario = event.currentTarget as HTMLFormElement | null;
      formulario
        ?.querySelector<HTMLElement>('input.ng-invalid, select.ng-invalid')
        ?.focus();
      return;
    }

    if (etapa < this.etapas().length - 1) {
      this.etapa.update((atual) => atual + 1);
      this.tituloEtapa()?.nativeElement.focus();
      return;
    }

    this.confirmacoes.markAllAsTouched();
    const documentos = confirmacao(this.documentos(), this.confirmacoes);
    if (!documentos || this.enviando()) return;
    const { endereco, ...empresa } = this.empresa.getRawValue();
    const { comoConheceu, detalheComoConheceu, avisosWhatsapp } =
      this.preferencias.getRawValue();
    this.enviando.set(true);
    this.api
      .cadastrar({
        responsavel: {
          ...this.responsavel.getRawValue(),
          endereco: this.endereco.getRawValue(),
        },
        empresa: incluirEmpresa
          ? {
              ...empresa,
              endereco: this.mesmoEndereco.value ? undefined : endereco,
            }
          : undefined,
        mesmoEndereco: incluirEmpresa ? this.mesmoEndereco.value : undefined,
        ...this.acesso.getRawValue(),
        comoConheceu: comoConheceu || undefined,
        detalheComoConheceu:
          comoConheceu === 'OUTRO' ? detalheComoConheceu : undefined,
        avisosWhatsapp,
        documentos,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.enviando.set(false)),
      )
      .subscribe({
        next: ({ empresaId }) => {
          this.acesso.reset();
          this.concluido.set(empresaId === null ? 'conta' : 'empresa');
        },
        error: (error: unknown) => {
          this.erro.set(mensagemCadastro(error));
          if (documentosAtualizados(error)) {
            this.confirmacoes.reset();
            this.documentos.set([]);
            this.carregarDocumentos(true);
          }
        },
      });
  }
}
