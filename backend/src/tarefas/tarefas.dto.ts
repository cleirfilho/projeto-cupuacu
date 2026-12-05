import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const categorias = [
  'Abertura ou alteração de empresa',
  'Fiscal',
  'Departamento pessoal',
  'Contábil',
  'Outros',
];
export const periodicidades = ['Semanal', 'Mensal', 'Anual', 'Avulsa'];
export const acoes = [
  'Publicar',
  'Enviar',
  'Complementar',
  'Concluir',
  'Cancelar',
  'Editar',
  'Assumir',
  'Atribuir',
  'Responder',
  'Pedir informações',
  'Resolver',
  'Encerrar',
  'Reabrir',
  'Adicionar informação',
  'Priorizar',
];
export class ArquivoDto {
  @IsString() @MinLength(1) @MaxLength(120) nome!: string;
  @IsString() @MaxLength(1398104) base64!: string;
}
export class ComArquivos {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => ArquivoDto)
  arquivos?: ArquivoDto[];
}
export class AvisosDto {
  @IsBoolean() email!: boolean;
  @IsBoolean() push!: boolean;
  @IsBoolean() publicacao!: boolean;
  @IsArray() @ArrayUnique() @IsIn([3, 1, 0], { each: true }) dias!: number[];
  @IsInt() @Min(1) @Max(365) intervalo!: number;
  @IsInt() @Min(0) @Max(30) repeticoes!: number;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) hora!: string;
}
export const avisosPadrao: AvisosDto = {
  email: true,
  push: true,
  publicacao: true,
  dias: [3, 1, 0],
  intervalo: 1,
  repeticoes: 1,
  hora: '09:00',
};
export class ObrigacaoDto extends ComArquivos {
  @IsString() @Matches(/\S/) @MaxLength(160) titulo!: string;
  @IsString() @Matches(/\S/) @MaxLength(6000) descricao!: string;
  @IsString() @MaxLength(6000) instrucoes!: string;
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(100)
  @IsInt({ each: true })
  @Min(1, { each: true })
  empresas?: number[];
  @IsOptional() @IsInt() @Min(1) destinatario?: number;
  @IsOptional() @IsInt() @Min(1) responsavel?: number;
  @IsIn(['Texto', 'Arquivo', 'Ambos']) exigencia!: string;
  @IsOptional() @ValidateNested() @Type(() => AvisosDto) avisos?: AvisosDto;
}
export class TarefaDto extends ObrigacaoDto {
  @IsISO8601({ strict: true }) @Matches(/^\d{4}-\d\d-\d\d$/) prazo!: string;
  @IsBoolean() publicar!: boolean;
}
export class ModeloDto extends ObrigacaoDto {
  @IsIn(['Semanal', 'Mensal', 'Anual']) periodicidade!: string;
  @IsInt() @Min(0) @Max(31) dia!: number;
  @IsInt() @Min(1) @Max(12) mes!: number;
  @IsISO8601({ strict: true }) @Matches(/^\d{4}-\d\d-\d\d$/) inicio!: string;
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d\d-\d\d$/)
  fim?: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) hora!: string;
  @IsInt() @Min(0) @Max(365) antecedencia!: number;
}
export class ChamadoDto extends ComArquivos {
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    description:
      'Empresa vinculada ao chamado. Sem empresa, o chamado pertence à conta autenticada.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  empresa?: number | null;
  @IsIn(categorias) categoria!: string;
  @IsString() @Matches(/\S/) @MaxLength(160) titulo!: string;
  @IsString() @Matches(/\S/) @MaxLength(6000) descricao!: string;
}
export class AcaoDto extends ComArquivos {
  @IsIn(acoes) acao!: string;
  @IsOptional() @IsString() @MaxLength(6000) texto?: string;
  @IsOptional() @IsInt() @Min(1) responsavel?: number;
  @IsOptional()
  @IsIn(['Baixa', 'Normal', 'Alta', 'Urgente'])
  prioridade?: string;
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d\d-\d\d$/)
  prazo?: string;
  @IsOptional() @IsString() @MaxLength(6000) instrucoes?: string;
}
export class EstadoDto {
  @IsIn(['Ativo', 'Pausado', 'Arquivado']) estado!: string;
}
export class DispositivoDto {
  @IsString() @MaxLength(2000) endpoint!: string;
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{87}$/) p256dh?: string;
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{22}$/) auth?: string;
}
