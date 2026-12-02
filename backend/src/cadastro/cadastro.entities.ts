import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum PapelEmpresa {
  ADMINISTRADOR = 'ADMINISTRADOR',
  MEMBRO = 'MEMBRO',
}

export enum StatusVinculo {
  PENDENTE = 'PENDENTE',
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
}

export enum TipoDocumento {
  TERMOS = 'TERMOS',
  PRIVACIDADE = 'PRIVACIDADE',
}

export enum OrigemAceite {
  AUTOCADASTRO = 'AUTOCADASTRO',
  CONVITE = 'CONVITE',
  CONTA = 'CONTA',
}

export interface Endereco {
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
}

@Entity({ name: 'empresas', synchronize: false })
export class Empresa {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  cnpj: string;

  @Column()
  razaoSocial: string;

  @Column({ type: 'varchar', nullable: true })
  nomeFantasia: string | null;

  @Column({ type: 'varchar', nullable: true })
  email: string | null;

  @Column({ type: 'varchar', nullable: true })
  telefone: string | null;

  @Column({ type: 'simple-json' })
  endereco: Endereco;

  @Column({ default: true })
  ativa: boolean;

  @CreateDateColumn()
  criadoEm: Date;

  @UpdateDateColumn()
  atualizadoEm: Date;
}

@Entity({ name: 'usuarios_empresas', synchronize: false })
export class UsuarioEmpresa {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  usuarioId: number;

  @Column()
  empresaId: number;

  @Column()
  papel: PapelEmpresa;

  @Column()
  status: StatusVinculo;

  @Column({ type: 'integer', nullable: true })
  iniciadoPorId: number | null;

  @CreateDateColumn()
  criadoEm: Date;

  @UpdateDateColumn()
  atualizadoEm: Date;

  @Column({ type: 'datetime', nullable: true })
  ativadoEm: Date | null;
}

@Entity({ name: 'convites_empresa', synchronize: false })
export class ConviteEmpresa {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  vinculoId: number;

  @Column()
  email: string;

  @Column()
  tokenHash: string;

  @Column({ type: 'datetime' })
  expiraEm: Date;

  @Column({ type: 'datetime', nullable: true })
  utilizadoEm: Date | null;

  @Column({ type: 'integer', nullable: true })
  enviadoPorId: number | null;

  @CreateDateColumn()
  criadoEm: Date;
}

@Entity({ name: 'documentos_legais', synchronize: false })
export class DocumentoLegal {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  tipo: TipoDocumento;

  @Column()
  versao: string;

  @Column({ type: 'text' })
  conteudo: string;

  @Column({ type: 'datetime', nullable: true })
  vigenteDesde: Date | null;

  @Column({ default: false })
  publicado: boolean;
}

@Entity({ name: 'aceites_documentos', synchronize: false })
export class AceiteDocumento {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  usuarioId: number;

  @Column()
  documentoId: number;

  @Column()
  acao: 'ACEITE' | 'CIENCIA';

  @Column()
  origem: OrigemAceite;

  @CreateDateColumn()
  registradoEm: Date;
}
