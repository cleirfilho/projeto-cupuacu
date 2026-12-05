import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { CadastroService } from '../../cadastro/cadastro.service';
import {
  chamadoEmAndamento,
  Item,
  TarefasApi,
  tarefaPendenteDeEnvio,
} from '../../tarefas/tarefas.api';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent {
  private readonly cadastro = inject(CadastroService);
  private readonly tarefas = inject(TarefasApi);

  protected readonly estado = toSignal(
    this.cadastro.conta().pipe(
      switchMap((conta) =>
        conta.role === 'ADMIN'
          ? this.carregarResumoAdmin()
          : this.carregarResumoUsuario(),
      ),
      catchError(() => of({ perfil: 'ERRO' as const })),
    ),
  );

  private carregarResumoUsuario() {
    return this.cadastro.empresas().pipe(
      switchMap((empresas) =>
        forkJoin([
          this.tarefas.get<Item[]>('itens/pessoais'),
          ...empresas
            .filter((empresa) => empresa.ativa)
            .map((empresa) =>
              this.tarefas.get<Item[]>(`itens?empresa=${empresa.id}`),
            ),
        ]),
      ),
      map((listas) => {
        const itens = [
          ...new Map(listas.flat().map((item) => [item.id, item])).values(),
        ];
        const tarefas = itens.filter((item) => item.tipo === 'Tarefa');
        const chamados = itens.filter((item) => item.tipo === 'Chamado');
        return {
          perfil: 'USUARIO' as const,
          indicadores: [
            { rotulo: 'Tarefas', total: tarefas.length },
            {
              rotulo: 'Tarefas pendentes de envio',
              total: tarefas.filter(tarefaPendenteDeEnvio).length,
            },
            { rotulo: 'Chamados', total: chamados.length },
            {
              rotulo: 'Chamados em andamento',
              total: chamados.filter(chamadoEmAndamento).length,
            },
          ],
        };
      }),
    );
  }

  private carregarResumoAdmin() {
    return forkJoin({
      itens: this.tarefas.get<Item[]>('itens'),
      pessoais: this.tarefas.get<Item[]>('itens/pessoais'),
      empresas: this.cadastro.empresas(),
    }).pipe(
      map(({ itens, pessoais, empresas }) => {
        const tarefas = itens.filter((item) => item.tipo === 'Tarefa');
        const tarefasPessoais = pessoais.filter(
          (item) => item.tipo === 'Tarefa',
        );
        const chamadosEmAndamento = itens.filter(chamadoEmAndamento);
        return {
          perfil: 'ADMIN' as const,
          indicadores: [
            {
              rotulo: 'Tarefas cadastradas',
              total: tarefas.length,
              icone: 'bi-list-check',
              cor: 'primary',
              acao: 'Gerenciar tarefas',
              rota: '/admin/tarefas/publicadas',
            },
            {
              rotulo: 'Empresas cadastradas',
              total: empresas.length,
              detalhe: `Ativas: ${empresas.filter((empresa) => empresa.ativa).length}`,
              icone: 'bi-buildings',
              cor: 'success',
              acao: 'Consultar empresas',
              rota: '/admin/empresas',
            },
            {
              rotulo: 'Minhas tarefas',
              total: tarefasPessoais.length,
              icone: 'bi-person-check',
              cor: 'warning',
              acao: 'Ver minhas tarefas',
              rota: '/admin/tarefas',
              parametros: { escopo: 'pessoal' },
            },
          ],
          tarefasRecentes: tarefasPessoais.slice(0, 5),
          chamadosRecentes: chamadosEmAndamento.slice(0, 5),
          resumo: [
            {
              rotulo: 'Tarefas aguardando análise',
              total: tarefas.filter(
                (item) => item.status === 'Enviada para análise',
              ).length,
            },
            {
              rotulo: 'Tarefas concluídas',
              total: tarefas.filter((item) => item.status === 'Concluída')
                .length,
            },
            {
              rotulo: 'Chamados em andamento',
              total: chamadosEmAndamento.length,
            },
          ],
        };
      }),
    );
  }
}
