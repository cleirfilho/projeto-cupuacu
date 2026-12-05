import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import {
  CadastroService,
  mensagemCadastro,
} from '../../cadastro/cadastro.service';

@Component({
  selector: 'app-empresas',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <header
      class="mb-4 p-3 p-md-4 bg-primary-subtle border border-primary-subtle rounded-4"
    >
      <h2 class="h3 mb-0">Empresas</h2>
    </header>
    @if (estado(); as resultado) {
      @if (resultado.erro) {
        <p class="alert alert-danger" role="alert">{{ resultado.erro }}</p>
      } @else {
        <div class="list-group shadow-sm">
          @for (empresa of resultado.empresas; track empresa.id) {
            <a
              class="list-group-item list-group-item-action d-flex flex-wrap gap-2 justify-content-between"
              [routerLink]="['/admin/empresas', empresa.id]"
            >
              <span>
                <strong class="d-block">{{
                  empresa.nomeFantasia || empresa.razaoSocial
                }}</strong>
                <small class="text-body-secondary">{{ empresa.cnpj }}</small>
              </span>
              @if (!empresa.ativa) {
                <span class="text-body-secondary">Inativa</span>
              }
            </a>
          } @empty {
            <p
              class="card bg-body-tertiary text-body-secondary p-3 p-md-4 mb-0"
            >
              Nenhuma empresa vinculada à sua conta.
            </p>
          }
        </div>
      }
    } @else {
      <p role="status" class="text-body-secondary">Carregando empresas…</p>
    }
  `,
})
export class EmpresasComponent {
  protected readonly estado = toSignal(
    inject(CadastroService)
      .empresas()
      .pipe(
        map((empresas) => ({ empresas, erro: '' })),
        catchError((error: unknown) =>
          of({ empresas: [], erro: mensagemCadastro(error) }),
        ),
      ),
  );
}
