import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';

export type Ambiente = 'restrita' | 'producao';

export interface Fiscal {
  habilitada: boolean;
  producao: boolean;
  municipio: string;
  inscricaoMunicipal: string;
  serie: string;
  simples: string;
  apuracao: string;
  regime: string;
}

export interface ConfigNfse {
  habilitada: boolean;
  podeEmitir: boolean;
  ambiente: Ambiente;
  fiscal?: Fiscal;
}

export interface Nota {
  operacao: string;
  competencia: string;
  codigoServico: string;
  nbs: string;
  codigoMunicipal: string;
  indicadorOperacao: string;
  cstIbsCbs: string;
  classificacaoIbsCbs: string;
  consumoPessoal: string;
  descricao: string;
  localPrestacao: string;
  valor: string;
  desconto: string;
  deducao: string;
  cstPisCofins: string;
  retencaoInss: string;
  retencaoIrrf: string;
  retencaoCsll: string;
  documentoTomador: string;
  nomeTomador: string;
  emailTomador: string;
  nifTomador: string;
  semNifTomador: string;
  paisTomador: string;
  cidadeTomador: string;
  estadoTomador: string;
  codigoPostalTomador: string;
  logradouroTomador: string;
  numeroTomador: string;
  bairroTomador: string;
  iss: string;
  retencao: string;
  aliquota: string;
  totalSimples: string;
  totalFederal: string;
  totalEstadual: string;
  totalMunicipal: string;
}

export interface Documento {
  id: number;
  empresa: number;
  ambiente: Ambiente;
  estado: string;
  numero: string | null;
  chave: string | null;
  competencia: string;
  valorCentavos: number;
  erro: string | null;
  dados?: Nota;
}

export interface Certificado {
  id: number;
  ativo: number;
  titular: string;
  validade: string;
  criado: string;
}

export interface Indicador {
  ambiente: Ambiente;
  estado: string;
  mes: string;
  total: number;
  faturamentoCentavos: number;
}

export interface Transmissao {
  id: number;
  documento: number | null;
  operacao: string;
  resultado: string;
  codigoHttp: number | null;
  duracaoMs: number | null;
  criado: string;
}

@Injectable({ providedIn: 'root' })
export class NfseApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private get headers() {
    return { Authorization: 'Bearer ' + (this.auth.getAccessToken() ?? '') };
  }

  pedir<T>(path: string, method = 'GET', body?: object) {
    return firstValueFrom(
      this.http.request<T>(method, '/api/nfse/' + path, {
        body,
        headers: this.headers,
      }),
    );
  }

  baixar(path: string) {
    return firstValueFrom(
      this.http.get('/api/nfse/' + path, {
        headers: this.headers,
        responseType: 'blob',
      }),
    );
  }
}

export async function mensagemNfse(erro: unknown): Promise<string> {
  if (erro instanceof HttpErrorResponse) {
    if (erro.status === 0) {
      return 'Não foi possível conectar à API do Cupuaçu. Confira a conexão e tente novamente.';
    }
    if (erro.status === 401) {
      return 'Sua sessão expirou. Entre novamente para continuar.';
    }

    let resposta: unknown = erro.error;
    if (resposta instanceof Blob && resposta.type.includes('json')) {
      try {
        resposta = JSON.parse(await resposta.text());
      } catch {
        resposta = null;
      }
    }

    if (resposta && typeof resposta === 'object' && 'message' in resposta) {
      const mensagem = resposta.message;
      if (Array.isArray(mensagem)) {
        const detalhes = mensagem
          .filter((item) => typeof item === 'string')
          .join(' ')
          .trim();
        if (detalhes) return detalhes;
      }
      if (typeof mensagem === 'string' && mensagem.trim()) return mensagem;
    }

    if (erro.status === 403)
      return 'Sua conta não tem permissão para essa operação.';
    return (
      'A API do Cupuaçu retornou HTTP ' +
      erro.status +
      ' ao processar a operação.'
    );
  }
  return 'Não foi possível concluir a operação de NFS-e.';
}
