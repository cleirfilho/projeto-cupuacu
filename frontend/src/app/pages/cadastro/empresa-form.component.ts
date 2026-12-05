import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { CampoCadastroComponent } from './campo-cadastro.component';
import { EnderecoComponent } from './endereco.component';
import { EmpresaForm } from './formulario';

@Component({
  selector: 'app-empresa-form',
  imports: [CampoCadastroComponent, EnderecoComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="row g-3">
      @if (mostrarCnpj()) {
        <div class="col-sm-5">
          <app-campo-cadastro
            [campoId]="prefixo() + '-cnpj'"
            [controle]="form().controls.cnpj"
            rotulo="CNPJ"
            mascara="cnpj"
            erro="Informe um CNPJ válido."
          />
        </div>
      }
      <div [class]="mostrarCnpj() ? 'col-sm-7' : 'col-12'">
        <app-campo-cadastro
          [campoId]="prefixo() + '-razao'"
          [controle]="form().controls.razaoSocial"
          rotulo="Razão social"
        />
      </div>
      <div class="col-12">
        <app-campo-cadastro
          [campoId]="prefixo() + '-fantasia'"
          [controle]="form().controls.nomeFantasia"
          rotulo="Nome fantasia (opcional)"
        />
      </div>
      <div class="col-sm-7">
        <app-campo-cadastro
          [campoId]="prefixo() + '-email'"
          [controle]="form().controls.email"
          rotulo="E-mail comercial (opcional)"
          tipo="email"
          erro="Informe um e-mail válido."
        />
      </div>
      <div class="col-sm-5">
        <app-campo-cadastro
          [campoId]="prefixo() + '-telefone'"
          [controle]="form().controls.telefone"
          rotulo="Telefone comercial (opcional)"
          mascara="telefone"
          erro="Informe um telefone com DDD."
        />
      </div>
    </div>
    <div class="mt-4"><ng-content /></div>
    @if (mostrarEndereco()) {
      <fieldset>
        <legend class="h6 mb-3">Endereço da empresa</legend>
        <app-endereco
          [prefixo]="prefixo() + '-endereco'"
          [form]="form().controls.endereco"
        />
      </fieldset>
    }
  `,
})
export class EmpresaFormComponent {
  readonly form = input.required<EmpresaForm>();
  readonly prefixo = input.required<string>();
  readonly mostrarCnpj = input(true);
  readonly mostrarEndereco = input(true);
}
