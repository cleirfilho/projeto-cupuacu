import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ConfigNfseDto {
  @ApiProperty() @IsBoolean() habilitada: boolean;
  @ApiProperty() @IsBoolean() producao: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() confirmarProducao?: boolean;
  @ApiProperty({ example: '1200401' }) @Matches(/^\d{7}$/) municipio: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{1,15}$/)
  inscricaoMunicipal?: string;
  @ApiProperty({ example: '1601' }) @Matches(/^[1-9]\d{0,4}$/) serie: string;
  @ApiProperty({ enum: ['1', '2', '3'] })
  @IsIn(['1', '2', '3'])
  simples: string;
  @ApiPropertyOptional({ enum: ['1', '2', '3'] })
  @IsOptional()
  @IsIn(['1', '2', '3'])
  apuracao?: string;
  @ApiProperty({ example: '0' }) @Matches(/^[0-6]$/) regime: string;
}

export class NotaNfseDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID('4') operacao: string;
  @ApiProperty({ example: '2026-12-01' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  competencia: string;
  @ApiProperty({ example: '010201' }) @Matches(/^\d{6}$/) codigoServico: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{9}$/) nbs?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{3}$/)
  codigoMunicipal?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{6}$/)
  indicadorOperacao?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{3}$/) cstIbsCbs?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{6}$/)
  classificacaoIbsCbs?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['0', '1'])
  consumoPessoal?: string;
  @ApiProperty() @IsString() @Length(1, 2000) descricao: string;
  @ApiProperty({ example: '1200401' })
  @Matches(/^\d{7}$/)
  localPrestacao: string;
  @ApiProperty({ example: '1500.00' })
  @Matches(/^(?!0\.00$)(0|[1-9]\d{0,11})\.\d{2}$/)
  valor: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^(0|[1-9]\d{0,11})\.\d{2}$/)
  desconto?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^(0|[1-9]\d{0,11})\.\d{2}$/)
  deducao?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{2}$/)
  cstPisCofins?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^(0|[1-9]\d{0,11})\.\d{2}$/)
  retencaoInss?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^(0|[1-9]\d{0,11})\.\d{2}$/)
  retencaoIrrf?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^(0|[1-9]\d{0,11})\.\d{2}$/)
  retencaoCsll?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^(\d{11}|\d{14})$/)
  documentoTomador?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 150)
  nomeTomador?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  emailTomador?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Za-z0-9-]{1,40}$/)
  nifTomador?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['0', '1', '2'])
  semNifTomador?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  paisTomador?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 60)
  cidadeTomador?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 60)
  estadoTomador?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 15)
  codigoPostalTomador?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  logradouroTomador?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 60)
  numeroTomador?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 60)
  bairroTomador?: string;
  @ApiProperty({ enum: ['1', '2', '3', '4'] })
  @IsIn(['1', '2', '3', '4'])
  iss: string;
  @ApiProperty({ enum: ['1', '2', '3'] })
  @IsIn(['1', '2', '3'])
  retencao: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{1,2}\.\d{2}$/)
  aliquota?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{1,2}\.\d{2}$/)
  totalSimples?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{1,2}\.\d{2}$/)
  totalFederal?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{1,2}\.\d{2}$/)
  totalEstadual?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{1,2}\.\d{2}$/)
  totalMunicipal?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() confirmarProducao?: boolean;
}

export class CertificadoNfseDto {
  @ApiProperty({ writeOnly: true }) @IsString() @Length(0, 256) senha: string;
}

export class CancelarNfseDto {
  @ApiProperty({ enum: ['1', '2', '9'] }) @IsIn(['1', '2', '9']) motivo:
    | '1'
    | '2'
    | '9';
  @ApiProperty() @IsString() @Length(15, 255) justificativa: string;
}

export class SubstituirNfseDto extends NotaNfseDto {
  @ApiProperty({ enum: ['01', '02', '03', '04', '05', '99'] })
  @IsIn(['01', '02', '03', '04', '05', '99'])
  motivoSubstituicao: string;
}

export class RascunhoNfseDto extends PartialType(
  OmitType(NotaNfseDto, ['operacao', 'confirmarProducao'] as const),
) {
  @ApiProperty({ format: 'uuid' }) @IsUUID('4') operacao: string;
}

export class ReferenciaNfseDto extends PartialType(
  OmitType(NotaNfseDto, ['operacao', 'confirmarProducao'] as const),
) {
  @ApiProperty() @IsString() @Length(1, 150) nome: string;
}

export class FiltrosNfseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  pagina?: number;
  @ApiPropertyOptional({ enum: ['restrita', 'producao'] })
  @IsOptional()
  @IsIn(['restrita', 'producao'])
  ambiente?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  estado?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  busca?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  emissaoDesde?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  emissaoAte?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  competenciaDesde?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  competenciaAte?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  ator?: number;
}
