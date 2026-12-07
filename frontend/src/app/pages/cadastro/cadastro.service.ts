import { DOCUMENT } from '@angular/common';
import {
  HttpClient,
  HttpErrorResponse,
  HttpHeaders,
} from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { Subject, tap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';

export const CADASTRO_API_ORIGIN = new InjectionToken<string>(
  'CADASTRO_API_ORIGIN',
  {
    factory: () => inject(DOCUMENT).location?.origin ?? '',
  },
);

export type TipoDocumento = 'TERMOS' | 'PRIVACIDADE';
export type PapelEmpresa = 'ADMINISTRADOR' | 'MEMBRO';
export type StatusVinculo = 'PENDENTE' | 'ATIVO' | 'INATIVO';

export interface ContaAutenticada {
  id: number;
  role: 'ADMIN' | 'USUARIO';
}

export interface DocumentoLegal {
  id: number;
  tipo: TipoDocumento;
  versao: string;
  conteudo: string;
  vigenteDesde: string | null;
  publicado: boolean;
}

export interface MinutaLegal extends DocumentoLegal {
  revisao: string;
}

export interface EditorDocumento {
  referencia: DocumentoLegal;
  minuta: MinutaLegal | null;
}

export interface ConfirmacaoDocumentos {
  termosId: number;
  aceitouTermos: boolean;
  privacidadeId: number;
  cientePrivacidade: boolean;
}

export interface Endereco {
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export interface NovaEmpresa {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  email: string;
  telefone: string;
  endereco?: Endereco;
}

export interface Empresa {
  id: number;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  ativa: boolean;
  podeAdministrar?: boolean;
  email?: string | null;
  telefone?: string | null;
  endereco?: Endereco;
}

export interface Usuario {
  id: number;
  nome: string | null;
  razaoSocial?: string | null;
  email: string;
  ativo: boolean;
  pendente?: boolean;
}

export interface UsuarioPainel extends Usuario {
  role: 'ADMIN' | 'USUARIO';
}

export interface UsuarioDetalhes extends UsuarioPainel {
  tipoPessoa: 'FISICA' | 'JURIDICA';
  cpf: string | null;
  cnpj: string | null;
  nomeFantasia: string | null;
  telefone: string | null;
  celular: string | null;
  endereco: Endereco | null;
}

export interface Vinculo {
  id: number;
  usuario: Usuario;
  papel: PapelEmpresa;
  status: StatusVinculo;
  ativadoEm: string | null;
}

export interface EmpresaVinculada
  extends Pick<Vinculo, 'id' | 'papel' | 'status' | 'ativadoEm'> {
  empresa: Empresa;
}

export interface CadastroPainel {
  usuario?: { nome: string; email: string };
  usuarioId?: number;
  acesso?: { senha: string; confirmarSenha: string };
  empresa?: NovaEmpresa;
  empresaId?: number;
  papel: PapelEmpresa;
}

export interface ResultadoConvite {
  empresaId: number;
  vinculoId: number;
  conviteEnviado: boolean | null;
}

export interface CadastroPublico {
  responsavel: {
    nome: string;
    email: string;
    cpf: string;
    celular: string;
    telefone: string;
    endereco: Endereco;
  };
  empresa?: NovaEmpresa;
  mesmoEndereco?: boolean;
  senha: string;
  confirmarSenha: string;
  avisosWhatsapp: boolean;
  comoConheceu?: string;
  detalheComoConheceu?: string;
  documentos: ConfirmacaoDocumentos;
}

export interface Convite {
  empresa: string;
  definirSenha: boolean;
  confirmarDocumentos: boolean;
}

export function mensagemCadastro(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 401)
      return 'Sua sessão expirou. Entre novamente para continuar.';
    const mensagem: unknown = error.error?.message;
    if (typeof mensagem === 'string') return mensagem;
    if (Array.isArray(mensagem))
      return 'Confira os dados informados no formulário e tente novamente.';
  }
  return 'Não foi possível concluir a solicitação. Tente novamente em instantes.';
}

export function documentosAtualizados(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    error.error?.code === 'DOCUMENTOS_ATUALIZADOS'
  );
}

@Injectable({ providedIn: 'root' })
export class CadastroService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = inject(CADASTRO_API_ORIGIN) + '/api';
  private readonly mudancaDocumentos = new Subject<void>();
  readonly mudancaDocumentos$ = this.mudancaDocumentos.asObservable();

  private autenticado() {
    const token = this.auth.getAccessToken();
    return {
      headers: new HttpHeaders(
        token ? { Authorization: 'Bearer ' + token } : {},
      ),
      transferCache: false,
    };
  }

  documentos(recarregar = false) {
    return this.http.get<DocumentoLegal[]>(this.api + '/documentos-legais', {
      transferCache: !recarregar,
    });
  }

  documento(tipo: TipoDocumento, versao?: string) {
    return this.http.get<DocumentoLegal>(
      this.api + '/documentos-legais/' + tipo,
      {
        params: versao ? { versao } : {},
      },
    );
  }

  cadastrar(dto: CadastroPublico) {
    return this.http.post<{ usuarioId: number; empresaId: number | null }>(
      this.api + '/cadastro',
      dto,
    );
  }

  convite(token: string) {
    return this.http.post<Convite>(this.api + '/convites/consultar', { token });
  }

  ativar(
    token: string,
    acesso?: { senha: string; confirmarSenha: string },
    documentos?: ConfirmacaoDocumentos,
  ) {
    return this.http.post<void>(this.api + '/convites/ativar', {
      token,
      acesso,
      documentos,
    });
  }

  conta() {
    return this.http.get<ContaAutenticada>(
      this.api + '/conta',
      this.autenticado(),
    );
  }

  documentosDaConta() {
    return this.http.get<{ documentos: DocumentoLegal[]; pendentes: number[] }>(
      this.api + '/conta/documentos',
      this.autenticado(),
    );
  }

  confirmarNaConta(dto: ConfirmacaoDocumentos) {
    return this.http
      .post<void>(this.api + '/conta/documentos', dto, this.autenticado())
      .pipe(tap(() => this.mudancaDocumentos.next()));
  }

  editorDocumento(tipo: TipoDocumento) {
    return this.http.get<EditorDocumento>(
      this.api + '/admin/documentos-legais/' + tipo,
      this.autenticado(),
    );
  }

  salvarMinuta(
    tipo: TipoDocumento,
    dto: { conteudo: string; revisao: string | null },
  ) {
    return this.http.put<MinutaLegal>(
      this.api + '/admin/documentos-legais/' + tipo,
      dto,
      this.autenticado(),
    );
  }

  publicarDocumento(tipo: TipoDocumento, revisao: string) {
    return this.http
      .post<DocumentoLegal>(
        this.api + '/admin/documentos-legais/' + tipo + '/publicar',
        { revisao, revisado: true },
        this.autenticado(),
      )
      .pipe(tap(() => this.mudancaDocumentos.next()));
  }

  empresas() {
    return this.http.get<Empresa[]>(this.api + '/empresas', this.autenticado());
  }

  empresa(id: number) {
    return this.http.get<Empresa>(
      this.api + '/empresas/' + id,
      this.autenticado(),
    );
  }

  atualizarEmpresa(
    id: number,
    dados: Omit<NovaEmpresa, 'cnpj' | 'nomeFantasia' | 'email' | 'telefone'> & {
      nomeFantasia: string | null;
      email: string | null;
      telefone: string | null;
      ativa?: boolean;
    },
  ) {
    return this.http.patch<void>(
      this.api + '/empresas/' + id,
      dados,
      this.autenticado(),
    );
  }

  usuarios() {
    return this.http.get<UsuarioPainel[]>(
      this.api + '/admin/cadastros/usuarios',
      this.autenticado(),
    );
  }

  usuario(id: number) {
    return this.http.get<UsuarioDetalhes>(
      this.api + '/users/' + id,
      this.autenticado(),
    );
  }

  atualizarUsuario(
    id: number,
    dados: Partial<Omit<UsuarioDetalhes, 'id' | 'pendente' | 'tipoPessoa'>> & {
      senha?: string;
    },
  ) {
    return this.http.patch<Usuario>(
      this.api + '/users/' + id,
      dados,
      this.autenticado(),
    );
  }

  removerUsuario(id: number) {
    return this.http.delete<void>(
      this.api + '/users/' + id,
      this.autenticado(),
    );
  }

  empresasDoUsuario(id: number) {
    return this.http.get<EmpresaVinculada[]>(
      this.api + '/admin/cadastros/usuarios/' + id + '/vinculos',
      this.autenticado(),
    );
  }

  cadastrarNoPainel(dto: CadastroPainel) {
    return this.http.post<ResultadoConvite>(
      this.api + '/admin/cadastros',
      dto,
      this.autenticado(),
    );
  }

  vinculos(empresaId: number) {
    return this.http.get<Vinculo[]>(
      this.api + '/empresas/' + empresaId + '/vinculos',
      this.autenticado(),
    );
  }

  atualizarVinculo(
    empresaId: number,
    id: number,
    dto: { papel?: PapelEmpresa; status?: 'ATIVO' | 'INATIVO' },
  ) {
    return this.http.patch<void>(
      this.api + '/empresas/' + empresaId + '/vinculos/' + id,
      dto,
      this.autenticado(),
    );
  }

  convidar(
    empresaId: number,
    dto: { nome: string; email: string; papel: PapelEmpresa },
  ) {
    return this.http.post<ResultadoConvite>(
      this.api + '/empresas/' + empresaId + '/convites',
      dto,
      this.autenticado(),
    );
  }

  reenviar(empresaId: number, id: number) {
    return this.http.post<ResultadoConvite>(
      this.api + '/empresas/' + empresaId + '/vinculos/' + id + '/convite',
      {},
      this.autenticado(),
    );
  }

  buscarCep(cep: string) {
    return this.http.get<{
      erro?: boolean | string;
      logradouro: string;
      bairro: string;
      localidade: string;
      uf: string;
    }>('https://viacep.com.br/ws/' + cep + '/json/', { transferCache: false });
  }
}
