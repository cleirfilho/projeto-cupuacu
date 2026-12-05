import { Routes } from '@angular/router';
import { adminRoleGuard } from '../admin/admin-role.guard';
import { TarefasComponent } from './tarefas.component';
export const tarefasRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: TarefasComponent,
    data: { tela: 'Painel' },
  },
  ...[
    ['publicadas', 'Tarefas publicadas'],
    ['modelos', 'Modelos recorrentes'],
    ['chamados', 'Chamados recebidos'],
  ].map(([path, tela]) => ({
    path,
    component: TarefasComponent,
    canActivate: [adminRoleGuard],
    data: { tela },
  })),
];
