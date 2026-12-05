import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
export interface Config {
  usuarios: { id: number; nome: string; email: string }[];
  fuso: string;
  hoje: string;
  categorias: string[];
  push: string;
  equipe: { id: number; nome: string }[];
}
export interface Item {
  id: number;
  empresa: number | null;
  destinatario: number | null;
  nomeDestinatario: string | null;
  nomeEmpresa: string;
  nomeResponsavel: string;
  responsavel: number;
  tipo: string;
  titulo: string;
  descricao: string;
  instrucoes: string;
  categoria: string;
  prioridade: string;
  status: string;
  prazo: string;
  criado: string;
  enviado: string;
  periodicidade: string;
  exigencia: string;
  respondida: number;
  novaResposta: number;
}
export interface Detalhe extends Item {
  historico: {
    id: number;
    nome: string;
    acao: string;
    status: string;
    texto: string;
    data: string;
  }[];
  arquivos: { id: number; evento: number; nome: string }[];
}
export function tarefaPendenteDeEnvio(item: Item): boolean {
  return ['Pendente de envio', 'Aguardando complementação'].includes(
    item.status,
  );
}

export function chamadoEmAndamento(item: Item): boolean {
  return (
    item.tipo === 'Chamado' &&
    ['Aberto', 'Em atendimento', 'Aguardando cliente'].includes(item.status)
  );
}
export interface Aviso {
  id: number;
  item: number;
  empresa: number | null;
  mensagem: string;
  momento: string;
  lida: number;
}
export interface Formulario {
  titulo: string;
  descricao: string;
  instrucoes: string;
  empresas: number[];
  destinatario?: number | null;
  responsavel: number | null;
  exigencia: string;
  prazo: string;
  publicar: boolean;
  periodicidade: string;
  inicio: string;
  fim: string;
  hora: string;
  mes: number;
  dia: number;
  antecedencia: number;
  avisos: {
    email: boolean;
    push: boolean;
    publicacao: boolean;
    dias: number[];
    intervalo: number;
    repeticoes: number;
    hora: string;
  };
}
export interface Modelo {
  id: number;
  estado: string;
  config: Formulario;
}
export interface Arquivo {
  nome: string;
  base64: string;
}
export async function carregarArquivos(
  input: HTMLInputElement,
): Promise<Arquivo[]> {
  const files = Array.from(input.files ?? []);
  if (files.length > 3 || files.some((f) => f.size > 1048576))
    throw new Error('Selecione até três arquivos de até 1 MiB cada.');
  return Promise.all(
    files.map(
      (f) =>
        new Promise<Arquivo>((resolve, reject) => {
          const leitor = new FileReader();
          leitor.onerror = () => reject(new Error('Falha ao ler arquivo.'));
          leitor.onload = () =>
            resolve({
              nome: f.name,
              base64: String(leitor.result).split(',')[1],
            });
          leitor.readAsDataURL(f);
        }),
    ),
  );
}
@Injectable({ providedIn: 'root' })
export class TarefasApi {
  private auth = inject(AuthService);
  private http = inject(HttpClient);
  private root = '/api/tarefas/';
  private get headers() {
    return { Authorization: 'Bearer ' + (this.auth.getAccessToken() ?? '') };
  }
  get<T>(path: string) {
    return firstValueFrom(
      this.http.get<T>(this.root + path, { headers: this.headers }),
    );
  }
  enviar<T = unknown>(path: string, body: unknown, method = 'POST') {
    return firstValueFrom(
      this.http.request<T>(method, this.root + path, {
        body,
        headers: this.headers,
      }),
    );
  }
  async baixar(item: number, id: number, nome: string) {
    const blob = await firstValueFrom(
      this.http.get(this.root + 'itens/' + item + '/arquivos/' + id, {
        responseType: 'blob',
        headers: this.headers,
      }),
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nome;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async push(chave: string, revogar: boolean) {
    if (
      !isSecureContext ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    )
      throw new Error(
        'Push indisponível. No iPhone, adicione o site à Tela de Início e abra pelo ícone.',
      );
    if (!revogar) {
      if (!chave)
        throw new Error(
          'As notificações push ainda não foram configuradas no servidor. Os avisos continuam na central.',
        );
      const permissao = await Notification.requestPermission();
      if (permissao === 'denied')
        throw new Error(
          'As notificações estão bloqueadas no navegador. Permita notificações para este site e tente novamente.',
        );
      if (permissao !== 'granted')
        throw new Error(
          'Permita as notificações quando o navegador pedir autorização. Os avisos continuam na central.',
        );
    }
    const reg = await navigator.serviceWorker.register('/tarefas-push.js', {
      scope: '/admin/tarefas',
    });
    if (!reg.active)
      await new Promise<void>((resolve, reject) => {
        const worker = reg.installing ?? reg.waiting;
        if (!worker) {
          reject(new Error('Falha no registro.'));
          return;
        }
        worker.addEventListener('statechange', () => {
          if (worker.state === 'activated') resolve();
          if (worker.state === 'redundant')
            reject(new Error('Registro interrompido.'));
        });
      });
    let sub = await reg.pushManager.getSubscription();
    if (revogar) {
      if (sub) {
        await this.enviar('dispositivos/revogar', { endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      return;
    }
    sub ??= await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: chave,
    });
    await this.enviar('dispositivos', {
      endpoint: sub.endpoint,
      ...sub.toJSON().keys,
    });
  }
}
