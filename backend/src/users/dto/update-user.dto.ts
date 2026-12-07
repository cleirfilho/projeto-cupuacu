import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsObject, IsOptional, ValidateNested } from 'class-validator';
import { EnderecoDto } from '../../common/dto/endereco.dto';
import { User } from '../user.entity';
import { CreateUserDto } from './create-user.dto';

export class UpdateUserDto extends PartialType(CreateUserDto) {
  @ApiPropertyOptional({ type: EnderecoDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EnderecoDto)
  endereco?: EnderecoDto | null;
}

export class DetalhesUserDto extends OmitType(User, [
  'endereco',
  'senha',
  'pendenteAtivacao',
  'senhaDefinidaNoConvite',
] as const) {
  @ApiPropertyOptional({ type: EnderecoDto, nullable: true })
  endereco: EnderecoDto | null;
}
