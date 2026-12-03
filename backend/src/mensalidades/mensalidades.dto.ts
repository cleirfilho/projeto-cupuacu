import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

const MAX_VALOR = 100_000_000;
const MAX_PESSOAS = 10_000;

const ValorEmCentavos = () =>
  applyDecorators(
    ApiProperty({
      minimum: 0,
      maximum: MAX_VALOR,
      description: 'Valor em centavos.',
    }),
    IsInt(),
    Min(0),
    Max(MAX_VALOR),
  );

const ValoresPorFaixa = (faixas: string) =>
  applyDecorators(
    ApiProperty({
      type: [Number],
      minItems: 4,
      maxItems: 4,
      description: 'Adicionais em centavos na ordem das faixas: ' + faixas,
    }),
    IsArray(),
    ArrayMinSize(4),
    ArrayMaxSize(4),
    IsInt({ each: true }),
    Min(0, { each: true }),
    Max(MAX_VALOR, { each: true }),
  );

export class TabelaComercialDto {
  @ValorEmCentavos()
  simples: number;

  @ValorEmCentavos()
  lucroPresumido: number;

  @ValorEmCentavos()
  socioAdicional: number;

  @ValorEmCentavos()
  funcionario: number;

  @ValorEmCentavos()
  premium: number;

  @ValoresPorFaixa('até 10, 11 a 30, 31 a 60 e acima de 60 documentos por mês.')
  documentos: number[];

  @ValoresPorFaixa(
    'até R$ 25 mil, até R$ 50 mil, até R$ 100 mil e acima de R$ 100 mil por mês.',
  )
  faturamento: number[];
}

export class TabelaComercialRespostaDto {
  @ApiProperty({ type: TabelaComercialDto, nullable: true })
  tabela: TabelaComercialDto | null;
}

export class SimularMensalidadeDto {
  @ApiProperty({ enum: ['simples', 'lucroPresumido'] })
  @IsIn(['simples', 'lucroPresumido'])
  regime: 'simples' | 'lucroPresumido';

  @ApiProperty({
    minimum: 1,
    maximum: MAX_PESSOAS,
    description: 'O total inclui o titular.',
  })
  @IsInt()
  @Min(1)
  @Max(MAX_PESSOAS)
  socios: number;

  @ApiProperty({ minimum: 0, maximum: MAX_PESSOAS })
  @IsInt()
  @Min(0)
  @Max(MAX_PESSOAS)
  funcionarios: number;

  @ApiProperty({
    minimum: 0,
    maximum: 3,
    description: 'Índice da faixa de documentos, em ordem crescente.',
  })
  @IsInt()
  @Min(0)
  @Max(3)
  faixaDocumentos: number;

  @ApiProperty({
    minimum: 0,
    maximum: 3,
    description: 'Índice da faixa de faturamento, em ordem crescente.',
  })
  @IsInt()
  @Min(0)
  @Max(3)
  faixaFaturamento: number;

  @ApiProperty({ enum: ['normal', 'premium'] })
  @IsIn(['normal', 'premium'])
  plano: 'normal' | 'premium';

  @ApiPropertyOptional({
    type: Number,
    minimum: 0,
    maximum: MAX_VALOR,
    nullable: true,
    description: 'Mensalidade atual em centavos.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_VALOR)
  mensalidadeAtual?: number | null;
}

export class SimulacaoMensalidadeDto {
  @ApiProperty({ description: 'Mensalidade do plano Normal em centavos.' })
  normal: number;

  @ApiProperty({ description: 'Mensalidade do plano Premium em centavos.' })
  premium: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Mensalidade atual menos o plano selecionado, em centavos.',
  })
  diferenca: number | null;
}
