import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EditorDocumentoComponent } from './editor-documento.component';

@Component({
  imports: [RouterLink, EditorDocumentoComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <header
      class="mb-4 p-3 p-md-4 bg-primary-subtle border border-primary-subtle rounded-4"
    >
      <nav aria-label="Localização">
        <ol class="breadcrumb small mb-2">
          <li class="breadcrumb-item">
            <a routerLink="/admin/dashboard">Painel</a>
          </li>
          <li class="breadcrumb-item active" aria-current="page">
            Termos de Uso e Política de Privacidade
          </li>
        </ol>
      </nav>
      <h1 class="h3 mb-2">Termos de Uso e Política de Privacidade</h1>
      <p class="mb-0 text-body-secondary">
        Edite e publique as versões dos documentos legais do site da Kupuassu.
      </p>
    </header>
    <div class="d-grid gap-3">
      <app-editor-documento tipo="TERMOS" />
      <app-editor-documento tipo="PRIVACIDADE" />
    </div>
  `,
})
export class DocumentosLegaisComponent {}
