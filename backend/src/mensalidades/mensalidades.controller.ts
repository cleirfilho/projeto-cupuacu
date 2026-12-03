import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  SimulacaoMensalidadeDto,
  SimularMensalidadeDto,
  TabelaComercialDto,
  TabelaComercialRespostaDto,
} from './mensalidades.dto';
import { MensalidadesService } from './mensalidades.service';

@ApiTags('Mensalidades')
@Controller('mensalidades')
export class MensalidadesController {
  constructor(private readonly mensalidades: MensalidadesService) {}

  @Post('simular')
  @HttpCode(200)
  @ApiOkResponse({ type: SimulacaoMensalidadeDto })
  @ApiServiceUnavailableResponse({
    description: 'Tabela comercial ainda não cadastrada.',
  })
  simular(@Body() dados: SimularMensalidadeDto) {
    return this.mensalidades.simular(dados);
  }
}

@ApiTags('Tabela comercial')
@ApiBearerAuth('access-token')
@ApiForbiddenResponse({ description: 'Acesso exclusivo de administradores.' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/tabela-comercial')
export class TabelaComercialController {
  constructor(private readonly mensalidades: MensalidadesService) {}

  @Get()
  @ApiOkResponse({ type: TabelaComercialRespostaDto })
  async consultar(): Promise<TabelaComercialRespostaDto> {
    return { tabela: await this.mensalidades.consultar() };
  }

  @Put()
  @ApiOkResponse({ type: TabelaComercialDto })
  salvar(@Body() dados: TabelaComercialDto) {
    return this.mensalidades.salvar(dados);
  }
}
