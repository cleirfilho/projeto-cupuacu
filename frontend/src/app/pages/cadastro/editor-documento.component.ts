import { DatePipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import {
  CadastroService,
  EditorDocumento,
  mensagemCadastro,
  TipoDocumento,
} from './cadastro.service';
import { documentosLinks } from './confirmacao-documentos.component';
import { texto } from './formulario';

@Component({
  selector: 'app-editor-documento',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './editor-documento.component.html',
})
export class EditorDocumentoComponent implements OnInit {
  readonly tipo = input.required<TipoDocumento>();
  private readonly api = inject(CadastroService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly links = documentosLinks;
  protected readonly estado = signal<EditorDocumento | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly erro = signal('');
  protected readonly aviso = signal('');
  protected readonly conteudo = this.fb.nonNullable.control('', texto(20000));
  protected readonly revisado = this.fb.nonNullable.control(false);

  ngOnInit() {
    this.carregar();
  }

  protected carregar() {
    this.erro.set('');
    this.aviso.set('');
    this.ocupado.set(true);
    this.api
      .editorDocumento(this.tipo())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.ocupado.set(false)),
      )
      .subscribe({
        next: (estado) => this.preencher(estado),
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  protected salvar(event: SubmitEvent) {
    event.preventDefault();
    const estado = this.estado();
    if (!estado || this.ocupado()) return;
    this.conteudo.markAsTouched();
    this.aviso.set('');
    if (this.conteudo.invalid) {
      this.erro.set('Preencha o texto do documento.');
      return;
    }

    this.erro.set('');
    this.ocupado.set(true);
    this.api
      .salvarMinuta(this.tipo(), {
        conteudo: this.conteudo.value,
        revisao: estado.minuta?.revisao ?? null,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.ocupado.set(false)),
      )
      .subscribe({
        next: (minuta) => {
          this.preencher({ ...estado, minuta });
          this.aviso.set('Minuta salva.');
        },
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  protected publicar() {
    const minuta = this.estado()?.minuta;
    if (
      !minuta ||
      this.conteudo.dirty ||
      !this.revisado.value ||
      this.ocupado()
    )
      return;
    this.erro.set('');
    this.aviso.set('');
    this.ocupado.set(true);
    this.api
      .publicarDocumento(this.tipo(), minuta.revisao)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.ocupado.set(false)),
      )
      .subscribe({
        next: (referencia) => {
          this.preencher({ referencia, minuta: null });
          this.aviso.set('Documento publicado com vigência imediata.');
        },
        error: (error: unknown) => this.erro.set(mensagemCadastro(error)),
      });
  }

  private preencher(estado: EditorDocumento) {
    this.estado.set(estado);
    this.conteudo.reset(estado.minuta?.conteudo ?? estado.referencia.conteudo);
    this.revisado.reset();
  }
}
