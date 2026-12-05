import { Component, DestroyRef, inject, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { finalize, timeout } from 'rxjs';
import { CadastroService } from './cadastro.service';
import { CampoCadastroComponent } from './campo-cadastro.component';
import { EnderecoForm, semMascara, ufs } from './formulario';

@Component({
  selector: 'app-endereco',
  imports: [CampoCadastroComponent, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './endereco.component.html',
})
export class EnderecoComponent {
  readonly form = input.required<EnderecoForm>();
  readonly prefixo = input.required<string>();
  protected readonly ufs = ufs;
  protected readonly buscando = signal(false);
  protected readonly aviso = signal('');
  private readonly api = inject(CadastroService);
  private readonly destroyRef = inject(DestroyRef);

  protected buscarCep() {
    const cep = semMascara(this.form().controls.cep.value, 'cep');
    if (cep.length !== 8) {
      this.form().controls.cep.markAsTouched();
      return;
    }
    this.aviso.set('');
    this.buscando.set(true);
    this.api
      .buscarCep(cep)
      .pipe(
        timeout(5000),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.buscando.set(false)),
      )
      .subscribe({
        next: (res) => {
          if (res.erro) {
            this.aviso.set(
              'CEP não encontrado. Preencha o endereço manualmente.',
            );
            return;
          }
          if (cep !== semMascara(this.form().controls.cep.value, 'cep')) return;
          const { logradouro, bairro, cidade, uf } = this.form().getRawValue();
          this.form().patchValue({
            logradouro: res.logradouro || logradouro,
            bairro: res.bairro || bairro,
            cidade: res.localidade || cidade,
            uf: res.uf || uf,
          });
          this.aviso.set('Confira o endereço e preencha o número.');
        },
        error: () =>
          this.aviso.set(
            'A busca por CEP está indisponível. Você pode preencher o endereço manualmente.',
          ),
      });
  }
}
