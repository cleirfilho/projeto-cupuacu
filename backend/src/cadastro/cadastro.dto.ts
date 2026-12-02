import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  PapelEmpresa,
  StatusVinculo,
  TipoDocumento,
} from './cadastro.entities';

export const ufs = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
];
export const canais = ['BUSCA', 'INDICACAO', 'REDES_SOCIAIS', 'OUTRO'];

function textValue(value: unknown, optional = false) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return optional && !trimmed ? undefined : trimmed;
}

const trim = () => Transform(({ value }) => textValue(value));
const optionalText = () => Transform(({ value }) => textValue(value, true));
const email = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || undefined : value,
  );
const unmask = () =>
  Transform(({ value }) =>
    typeof value === 'string'
      ? value
          .trim()
          .replace(/[./()\s-]/g, '')
          .toUpperCase() || undefined
      : value,
  );

export class EnderecoDto {
  @ApiProperty({ example: '01001000' })
  @unmask()
  @Matches(/^\d{8}$/)
  cep: string;

  @ApiProperty()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  logradouro: string;

  @ApiProperty()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  numero: string;

  @ApiPropertyOptional()
  @optionalText()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  complemento?: string;

  @ApiProperty()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  bairro: string;

  @ApiProperty()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  cidade: string;

  @ApiProperty({ enum: ufs })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(ufs)
  uf: string;
}

export class EmpresaDto {
  @ApiProperty({ example: '12345678000195' })
  @unmask()
  @Matches(/^[A-Z0-9]{12}\d{2}$/)
  cnpj: string;

  @ApiProperty()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  razaoSocial: string;

  @ApiPropertyOptional()
  @optionalText()
  @IsOptional()
  @IsString()
  @MaxLength(180)
  nomeFantasia?: string;

  @ApiPropertyOptional()
  @email()
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional()
  @unmask()
  @IsOptional()
  @Matches(/^\d{10,11}$/)
  telefone?: string;

  @ApiProperty()
  @IsObject()
  @ValidateNested()
  @Type(() => EnderecoDto)
  @IsNotEmpty()
  endereco: EnderecoDto;
}

export class EmpresaCadastroDto extends OmitType(EmpresaDto, ['endereco']) {
  @ApiPropertyOptional({ type: EnderecoDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EnderecoDto)
  endereco?: EnderecoDto;
}

export class AlterarEmpresaDto extends PartialType(
  OmitType(EmpresaDto, ['cnpj']),
  { skipNullProperties: false },
) {
  @ApiPropertyOptional()
  @ValidateIf((dto: AlterarEmpresaDto) => dto.ativa !== undefined)
  @IsBoolean()
  ativa?: boolean;
}

export class UsuarioConviteDto {
  @ApiProperty()
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  nome: string;

  @ApiProperty()
  @email()
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class ResponsavelDto extends UsuarioConviteDto {
  @ApiProperty()
  @unmask()
  @Matches(/^\d{11}$/)
  cpf: string;

  @ApiProperty()
  @unmask()
  @Matches(/^[1-9]\d9\d{8}$/)
  celular: string;

  @ApiPropertyOptional()
  @unmask()
  @IsOptional()
  @Matches(/^[1-9]\d{9}$/)
  telefone?: string;

  @ApiProperty({ type: EnderecoDto })
  @IsObject()
  @ValidateNested()
  @Type(() => EnderecoDto)
  @IsNotEmpty()
  endereco: EnderecoDto;
}

export class ConfirmarDocumentosDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  termosId: number;

  @ApiProperty()
  @Equals(true)
  aceitouTermos: boolean;

  @ApiProperty()
  @IsInt()
  @Min(1)
  privacidadeId: number;

  @ApiProperty()
  @Equals(true)
  cientePrivacidade: boolean;
}

export class NovaSenhaDto {
  @ApiProperty({ minLength: 8, maxLength: 72, writeOnly: true })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  senha: string;

  @ApiProperty({ minLength: 8, maxLength: 72, writeOnly: true })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  confirmarSenha: string;
}

export class CadastroPublicoDto extends NovaSenhaDto {
  @ApiProperty({ type: ResponsavelDto })
  @IsObject()
  @ValidateNested()
  @Type(() => ResponsavelDto)
  @IsNotEmpty()
  responsavel: ResponsavelDto;

  @ApiPropertyOptional({
    type: EmpresaCadastroDto,
    description: 'Informe somente para cadastrar uma empresa que já tem CNPJ',
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EmpresaCadastroDto)
  empresa?: EmpresaCadastroDto;

  @ApiPropertyOptional({
    default: false,
    description:
      'Usar o endereço do responsável quando uma empresa for informada',
  })
  @IsOptional()
  @IsBoolean()
  mesmoEndereco?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  avisosWhatsapp?: boolean;

  @ApiPropertyOptional({ enum: canais })
  @IsOptional()
  @IsIn(canais)
  comoConheceu?: string;

  @ApiPropertyOptional()
  @trim()
  @ValidateIf(
    (dto: CadastroPublicoDto) =>
      dto.comoConheceu === 'OUTRO' || dto.detalheComoConheceu !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  detalheComoConheceu?: string;

  @ApiProperty({ type: ConfirmarDocumentosDto })
  @IsObject()
  @ValidateNested()
  @Type(() => ConfirmarDocumentosDto)
  @IsNotEmpty()
  documentos: ConfirmarDocumentosDto;
}

export class CadastroPainelDto {
  @ApiPropertyOptional({ type: UsuarioConviteDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => UsuarioConviteDto)
  usuario?: UsuarioConviteDto;

  @ApiPropertyOptional()
  @IsOptional()
  @Min(1)
  @IsInt()
  usuarioId?: number;

  @ApiPropertyOptional({ type: EmpresaDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EmpresaDto)
  empresa?: EmpresaDto;

  @ApiPropertyOptional()
  @IsOptional()
  @Min(1)
  @IsInt()
  empresaId?: number;

  @ApiPropertyOptional({ enum: PapelEmpresa, default: PapelEmpresa.MEMBRO })
  @IsOptional()
  @IsEnum(PapelEmpresa)
  papel?: PapelEmpresa;
}

export class ConvidarMembroDto extends UsuarioConviteDto {
  @ApiPropertyOptional({ enum: PapelEmpresa, default: PapelEmpresa.MEMBRO })
  @IsOptional()
  @IsEnum(PapelEmpresa)
  papel?: PapelEmpresa;
}

export class AlterarVinculoDto {
  @ApiPropertyOptional({ enum: PapelEmpresa })
  @IsOptional()
  @IsEnum(PapelEmpresa)
  papel?: PapelEmpresa;

  @ApiPropertyOptional({ enum: [StatusVinculo.ATIVO, StatusVinculo.INATIVO] })
  @IsOptional()
  @IsIn([StatusVinculo.ATIVO, StatusVinculo.INATIVO])
  status?: StatusVinculo;
}

export class TokenConviteDto {
  @ApiProperty({ writeOnly: true })
  @Matches(/^[a-f0-9]{64}$/)
  token: string;
}

export class AtivarConviteDto extends TokenConviteDto {
  @ApiPropertyOptional({ type: NovaSenhaDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => NovaSenhaDto)
  acesso?: NovaSenhaDto;

  @ApiPropertyOptional({ type: ConfirmarDocumentosDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ConfirmarDocumentosDto)
  documentos?: ConfirmarDocumentosDto;
}

export class DocumentoVisivelDto {
  @ApiProperty()
  id: number;

  @ApiProperty({ enum: TipoDocumento })
  tipo: TipoDocumento;

  @ApiProperty()
  versao: string;

  @ApiProperty()
  conteudo: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  vigenteDesde: Date | null;

  @ApiProperty()
  publicado: boolean;
}

export class MinutaLegalDto extends DocumentoVisivelDto {
  @ApiProperty()
  revisao: string;
}

export class EditorDocumentoDto {
  @ApiProperty({ type: DocumentoVisivelDto })
  referencia: DocumentoVisivelDto;

  @ApiProperty({ type: MinutaLegalDto, nullable: true })
  minuta: MinutaLegalDto | null;
}

export class SalvarMinutaDto {
  @ApiProperty({ example: '1.0', maxLength: 40 })
  @trim()
  @Matches(/^[A-Za-z0-9]+(?:[._-][A-Za-z0-9]+)*$/)
  @MaxLength(40)
  versao: string;

  @ApiProperty({ maxLength: 20000 })
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20000)
  conteudo: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Nulo ao iniciar uma minuta',
  })
  @ValidateIf((_, valor: unknown) => valor !== null)
  @Matches(/^[a-f0-9]{64}$/)
  revisao: string | null;
}

export class PublicarDocumentoDto {
  @ApiProperty()
  @Matches(/^[a-f0-9]{64}$/)
  revisao: string;

  @ApiProperty()
  @Equals(true)
  revisado: boolean;
}

export class ConviteResultadoDto {
  @ApiProperty()
  vinculoId: number;

  @ApiProperty()
  empresaId: number;

  @ApiProperty({
    nullable: true,
    type: Boolean,
    description: 'Nulo para vínculo direto sem convite',
  })
  conviteEnviado: boolean | null;
}

export class ReferenciaCadastroDto {
  @ApiProperty()
  usuarioId: number;

  @ApiProperty({ type: Number, nullable: true })
  empresaId: number | null;
}

export class EmpresaVisivelDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  cnpj: string;

  @ApiProperty()
  razaoSocial: string;

  @ApiProperty({ type: String, nullable: true })
  nomeFantasia: string | null;

  @ApiProperty()
  ativa: boolean;

  @ApiPropertyOptional()
  podeAdministrar?: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  email?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  telefone?: string | null;

  @ApiPropertyOptional({ type: EnderecoDto })
  endereco?: EnderecoDto;
}

export class UsuarioVinculadoDto {
  @ApiProperty()
  id: number;

  @ApiProperty({ type: String, nullable: true })
  nome: string | null;

  @ApiProperty()
  email: string;

  @ApiProperty()
  ativo: boolean;

  @ApiProperty()
  pendente: boolean;
}

export class VinculoVisivelDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  empresaId: number;

  @ApiProperty()
  usuarioId: number;

  @ApiProperty({ enum: PapelEmpresa })
  papel: PapelEmpresa;

  @ApiProperty({ enum: StatusVinculo })
  status: StatusVinculo;

  @ApiProperty({ type: Number, nullable: true })
  iniciadoPorId: number | null;

  @ApiProperty({ type: String, format: 'date-time' })
  criadoEm: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  atualizadoEm: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  ativadoEm: Date | null;

  @ApiProperty({ type: UsuarioVinculadoDto })
  usuario: UsuarioVinculadoDto;
}

export class ConviteVisivelDto {
  @ApiProperty()
  empresa: string;

  @ApiProperty()
  definirSenha: boolean;
}

export class ContaDocumentosDto {
  @ApiProperty({ type: [DocumentoVisivelDto] })
  documentos: DocumentoVisivelDto[];

  @ApiProperty({ type: [Number] })
  pendentes: number[];
}
