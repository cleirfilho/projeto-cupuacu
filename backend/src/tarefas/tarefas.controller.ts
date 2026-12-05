import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AtorCadastro } from '../cadastro/empresas.service';
import { TarefasService, equipe } from './tarefas.service';
import { EntregasService } from './entregas.service';
import {
  AcaoDto,
  categorias,
  ChamadoDto,
  DispositivoDto,
  EstadoDto,
  ModeloDto,
  TarefaDto,
} from './tarefas.dto';
import { ocorrencias } from './calendario';
type Sessao = { user: AtorCadastro };
@ApiTags('Tarefas e solicitações')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('tarefas')
export class TarefasController {
  constructor(
    private tarefas: TarefasService,
    private entregas: EntregasService,
    private db: DataSource,
  ) {}
  @Get('config') async config(@Req() r: Sessao) {
    return {
      fuso: this.tarefas.central.fuso,
      hoje: this.tarefas.central.agora().slice(0, 10),
      categorias,
      usuarios:
        r.user.role === 'ADMIN'
          ? await this.db.query(
              'SELECT id,COALESCE(nome,razaoSocial,email) AS nome,email FROM users WHERE ativo=1 ORDER BY nome,email',
            )
          : [],
      push: this.entregas.chave(),
      equipe:
        r.user.role === 'ADMIN'
          ? await this.db.query(
              "SELECT id,nome FROM users WHERE role='ADMIN' AND ativo=1 ORDER BY nome",
            )
          : [],
    };
  }
  @Get('avisos') avisos(@Req() r: Sessao) {
    return this.tarefas.central.central(r.user.id);
  }
  @Get('avisos/:token') aviso(@Req() r: Sessao, @Param('token') token: string) {
    return this.entregas.destino(r.user, token);
  }
  @Post('dispositivos') dispositivo(
    @Req() r: Sessao,
    @Body() d: DispositivoDto,
  ) {
    return this.entregas.dispositivo(r.user.id, d);
  }
  @Post('dispositivos/revogar') revogar(
    @Req() r: Sessao,
    @Body() d: DispositivoDto,
  ) {
    return this.entregas.dispositivo(r.user.id, d, true);
  }
  @Get('itens') itens(
    @Req() r: Sessao,
    @Query('empresa', new ParseIntPipe({ optional: true })) empresa?: number,
  ) {
    return this.tarefas.listar(r.user, empresa);
  }
  @Get('itens/pessoais') pessoais(@Req() r: Sessao) {
    return this.tarefas.listar(r.user, undefined, true);
  }
  @Get('itens/:id') detalhe(
    @Req() r: Sessao,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.tarefas.detalhe(r.user, id);
  }
  @Post('itens/:id/leitura') leitura(
    @Req() r: Sessao,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.tarefas.ler(r.user, id);
  }
  @Get('itens/:id/arquivos/:arquivo')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async arquivo(
    @Req() r: Sessao,
    @Param('id', ParseIntPipe) id: number,
    @Param('arquivo', ParseIntPipe) arquivo: number,
  ) {
    const f = await this.tarefas.download(r.user, id, arquivo);
    return new StreamableFile(f.dados, {
      type: f.mime,
      disposition: "attachment; filename*=UTF-8''" + encodeURIComponent(f.nome),
    });
  }
  @Post('obrigacoes') obrigacao(@Req() r: Sessao, @Body() d: TarefaDto) {
    return this.tarefas.criar(r.user, d);
  }
  @Post('chamados') chamado(@Req() r: Sessao, @Body() d: ChamadoDto) {
    return this.tarefas.chamado(r.user, d);
  }
  @Post('itens/:id/acoes') agir(
    @Req() r: Sessao,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: AcaoDto,
  ) {
    return this.tarefas.agir(r.user, id, d);
  }
  @Get('modelos') modelos(@Req() r: Sessao) {
    return this.tarefas.modelos(r.user);
  }
  @Post('modelos/previa') previa(@Req() r: Sessao, @Body() d: ModeloDto) {
    equipe(r.user);
    return ocorrencias(d, this.tarefas.central.agora().slice(0, 10), 5);
  }
  @Post('modelos') modelo(@Req() r: Sessao, @Body() d: ModeloDto) {
    return this.tarefas.salvarModelo(r.user, d);
  }
  @Put('modelos/:id') editar(
    @Req() r: Sessao,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: ModeloDto,
  ) {
    return this.tarefas.salvarModelo(r.user, d, id);
  }
  @Patch('modelos/:id') estado(
    @Req() r: Sessao,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: EstadoDto,
  ) {
    return this.tarefas.estado(r.user, id, d.estado);
  }
}
