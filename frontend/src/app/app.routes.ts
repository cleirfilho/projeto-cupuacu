import { Route } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { adminRoleGuard } from './pages/admin/admin-role.guard';
import { loginGuard } from './pages/login/login.guard';

export const appRoutes: Route[] = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Kupuassu | Assessoria contábil',
    loadComponent: () =>
      import('./site/site.component').then(
        (component) => component.SiteComponent,
      ),
  },
  {
    path: 'blog',
    loadChildren: () =>
      import('./site/blog/blog.routes').then((module) => module.blogRoutes),
  },
  {
    path: 'login',
    title: 'Entrar na conta | Kupuassu',
    canActivate: [loginGuard],
    loadComponent: () =>
      import('./pages/login/login.component').then(
        (component) => component.LoginComponent,
      ),
  },
  {
    path: 'recuperar-senha',
    title: 'Recuperar senha | Kupuassu',
    loadComponent: () =>
      import('./pages/login/recuperar-senha.component').then(
        (component) => component.RecuperarSenhaComponent,
      ),
  },
  {
    path: 'redefinir-senha',
    title: 'Redefinir senha | Kupuassu',
    data: { redefinir: true },
    loadComponent: () =>
      import('./pages/login/recuperar-senha.component').then(
        (component) => component.RecuperarSenhaComponent,
      ),
  },
  {
    path: 'cadastro',
    title: 'Criar conta | Kupuassu',
    loadComponent: () =>
      import('./pages/cadastro/cadastro.component').then(
        (component) => component.CadastroComponent,
      ),
  },
  {
    path: 'ativar-conta',
    title: 'Convite | Kupuassu',
    loadComponent: () =>
      import('./pages/cadastro/ativar-conta.component').then(
        (component) => component.AtivarContaComponent,
      ),
  },
  {
    path: 'termos-de-uso',
    title: 'Termos de Uso | Kupuassu',
    data: { tipo: 'TERMOS' },
    loadComponent: () =>
      import('./pages/cadastro/documento-legal.component').then(
        (component) => component.DocumentoLegalComponent,
      ),
  },
  {
    path: 'politica-de-privacidade',
    title: 'Política de Privacidade | Kupuassu',
    data: { tipo: 'PRIVACIDADE' },
    loadComponent: () =>
      import('./pages/cadastro/documento-legal.component').then(
        (component) => component.DocumentoLegalComponent,
      ),
  },
  {
    path: 'admin',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layouts/admin-layout/admin-layout.component').then(
        (component) => component.AdminLayoutComponent,
      ),
    children: [
      {
        path: 'notas-fiscais',
        loadComponent: () =>
          import('./pages/nfse/nfse.component').then((m) => m.NfseComponent),
      },
      {
        path: 'tarefas',
        loadChildren: () =>
          import('./pages/tarefas/tarefas.routes').then((m) => m.tarefasRoutes),
      },
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'instagram',
        title: 'Instagram | Kupuassu',
        canActivate: [adminRoleGuard],
        loadComponent: () =>
          import('./pages/admin/instagram/admin-instagram.component').then(
            (component) => component.AdminInstagramComponent,
          ),
      },
      {
        path: 'blog',
        loadChildren: () =>
          import('./pages/admin/blog/admin-blog.routes').then(
            (module) => module.adminBlogRoutes,
          ),
      },
      {
        path: 'cadastros',
        loadComponent: () =>
          import('./pages/admin/cadastros/cadastros.component').then(
            (component) => component.CadastrosComponent,
          ),
      },
      {
        path: 'empresas',
        loadComponent: () =>
          import('./pages/admin/cadastros/empresas.component').then(
            (component) => component.EmpresasComponent,
          ),
      },
      {
        path: 'empresas/:id',
        loadComponent: () =>
          import('./pages/admin/cadastros/empresa.component').then(
            (component) => component.EmpresaComponent,
          ),
      },
      {
        path: 'documentos-da-conta',
        pathMatch: 'full',
        redirectTo: 'documentos-legais',
      },
      {
        path: 'documentos-legais',
        title: 'Termos de Uso e Política de Privacidade',
        canActivate: [adminRoleGuard],
        loadComponent: () =>
          import('./pages/cadastro/documentos-legais.component').then(
            (component) => component.DocumentosLegaisComponent,
          ),
      },
      {
        path: 'confirmar-documentos',
        title: 'Termos de Uso e Política de Privacidade',
        loadComponent: () =>
          import('./pages/cadastro/documentos-conta.component').then(
            (component) => component.DocumentosContaComponent,
          ),
      },
      {
        path: 'tabela-comercial',
        title: 'Tabela comercial | Kupuaçu',
        canActivate: [adminRoleGuard],
        loadComponent: () =>
          import(
            './pages/admin/tabela-comercial/tabela-comercial.component'
          ).then((component) => component.TabelaComercialComponent),
      },
      {
        path: 'simulador',
        title: 'Simulador de mensalidades | Kupuaçu',
        loadComponent: () =>
          import(
            './features/simulador-mensalidade/simulador-mensalidade.component'
          ).then((component) => component.SimuladorMensalidadeComponent),
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./pages/admin/dashboard/dashboard.component').then(
            (component) => component.DashboardComponent,
          ),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
