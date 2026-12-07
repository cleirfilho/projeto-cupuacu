import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const types = ['IMAGE', 'VIDEO', 'REELS', 'CAROUSEL_ALBUM'];

export class InstagramPostsQuery {
  @ApiPropertyOptional({ example: 1 })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  accountId?: number;
  @ApiPropertyOptional({ enum: types })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsIn(types)
  type?: string;
  @ApiPropertyOptional({ format: 'date', example: '2026-01-01' })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsDateString({ strict: true })
  from?: string;
  @ApiPropertyOptional({ format: 'date', example: '2026-02-01' })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsDateString({ strict: true })
  to?: string;
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsIn(['true', 'false'])
  selected?: string;
  @ApiPropertyOptional({ example: 'contabilidade' })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsString()
  @Length(0, 200)
  text?: string;
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page = 1;
}

export class InstagramAccountUpdate {
  @ApiProperty({ example: true })
  @IsBoolean()
  isActive!: boolean;
}

export class InstagramPostUpdate {
  @ApiPropertyOptional()
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsBoolean()
  showOnWebsite?: boolean;
  @ApiPropertyOptional()
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsBoolean()
  isFeatured?: boolean;
}

export class InstagramPostIds {
  @ApiProperty({ type: [Number], example: [12, 21] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  ids!: number[];
}

export class InstagramBulkUpdate extends InstagramPostIds {
  @ApiProperty({ example: true })
  @IsBoolean()
  showOnWebsite!: boolean;
}

export class InstagramSettingsUpdate {
  @ApiPropertyOptional()
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsBoolean()
  enabled?: boolean;
  @ApiPropertyOptional()
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 120)
  title?: string;
  @ApiPropertyOptional()
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsString()
  @Length(0, 300)
  subtitle?: string;
  @ApiPropertyOptional({ minimum: 1, maximum: 100 })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
  @ApiPropertyOptional({ minimum: 1, maximum: 6 })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(6)
  columns?: number;
  @ApiPropertyOptional({ enum: ['grid', 'carousel'] })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsIn(['grid', 'carousel'])
  layout?: string;
  @ApiPropertyOptional()
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsBoolean()
  showCaptions?: boolean;
  @ApiPropertyOptional()
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsBoolean()
  showProfile?: boolean;
  @ApiPropertyOptional()
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsBoolean()
  showDate?: boolean;
  @ApiPropertyOptional()
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsBoolean()
  showLink?: boolean;
  @ApiPropertyOptional({ default: 30, minimum: 5, maximum: 1440 })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsInt()
  @Min(5)
  @Max(1440)
  syncMinutes?: number;
  @ApiPropertyOptional({ enum: ['manual', 'chronological'] })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsIn(['manual', 'chronological'])
  order?: string;
}
