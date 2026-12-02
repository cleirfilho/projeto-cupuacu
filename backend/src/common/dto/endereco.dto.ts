import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const ufs = [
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

function textValue(value: unknown, optional = false) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return optional && !trimmed ? undefined : trimmed;
}

export const trim = () => Transform(({ value }) => textValue(value));
export const optionalText = () =>
  Transform(({ value }) => textValue(value, true));
export const unmask = () =>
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
