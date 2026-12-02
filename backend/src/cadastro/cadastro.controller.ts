import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  AlterarEmpresaDto,
  AlterarVinculoDto,
  AtivarConviteDto,
  CadastroPainelDto,
  CadastroPublicoDto,
  ConfirmarDocumentosDto,
  ContaDocumentosDto,
  ConviteResultadoDto,
  ConviteVisivelDto,
  ConvidarMembroDto,
  DocumentoVisivelDto,
  EditorDocumentoDto,
  EmpresaDto,
  EmpresaVinculadaDto,
  EmpresaVisivelDto,
  MinutaLegalDto,
  PublicarDocumentoDto,
  ReferenciaCadastroDto,
  SalvarMinutaDto,
  TokenConviteDto,
  UsuarioPainelDto,
  VinculoVisivelDto,
} from './cadastro.dto';
import { TipoDocumento } from './cadastro.entities';
import { CadastroService } from './cadastro.service';
import { DocumentosService } from './documentos.service';
import { AtorCadastro, EmpresasService } from './empresas.service';

type RequisicaoAutenticada = { user: AtorCadastro };

@ApiTags('Administração de documentos legais')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({ description: 'Sessão inválida ou expirada' })
@ApiForbiddenResponse({ description: 'Requer administrador da plataforma' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/documentos-legais')
export class AdminDocumentosController {
  constructor(private readonly documentos: DocumentosService) {}

  @Get(':tipo')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consultar a referência pública e a minuta privada',
  })
  @ApiOkResponse({ type: EditorDocumentoDto })
  editor(@Param('tipo', new ParseEnumPipe(TipoDocumento)) tipo: TipoDocumento) {
    return this.documentos.editor(tipo);
  }

  @Put(':tipo')
  @ApiOperation({ summary: 'Salvar o texto da minuta com versão automática' })
  @ApiOkResponse({ type: MinutaLegalDto })
  @ApiConflictResponse({ description: 'Revisão da minuta alterada' })
  salvarMinuta(
    @Param('tipo', new ParseEnumPipe(TipoDocumento)) tipo: TipoDocumento,
    @Body() dto: SalvarMinutaDto,
  ) {
    return this.documentos.salvarMinuta(tipo, dto);
  }

  @Post(':tipo/publicar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Publicar a minuta revisada com vigência imediata' })
  @ApiOkResponse({ type: DocumentoVisivelDto })
  @ApiConflictResponse({ description: 'Minuta ausente ou revisão alterada' })
  publicar(
    @Param('tipo', new ParseEnumPipe(TipoDocumento)) tipo: TipoDocumento,
    @Body() dto: PublicarDocumentoDto,
  ) {
    return this.documentos.publicar(tipo, dto);
  }
}

@ApiTags('Cadastro e documentos')
@Controller()
export class CadastroController {
  constructor(
    private readonly cadastro: CadastroService,
    private readonly documentos: DocumentosService,
  ) {}

  @Get('documentos-legais')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consultar versões vigentes ou minutas para leitura',
  })
  @ApiOkResponse({ type: [DocumentoVisivelDto] })
  documentosVisiveis() {
    return this.documentos.visiveis();
  }

  @Get('documentos-legais/:tipo')
  @Header('Cache-Control', 'no-store')
  @ApiQuery({ name: 'versao', required: false, type: String })
  @ApiOkResponse({ type: DocumentoVisivelDto })
  @ApiNotFoundResponse({ description: 'Versão indisponível' })
  documentoPorVersao(
    @Param('tipo', new ParseEnumPipe(TipoDocumento)) tipo: TipoDocumento,
    @Query('versao') versao?: string,
  ) {
    return this.documentos.porVersao(tipo, versao);
  }

  @Post('cadastro')
  @ApiOperation({
    summary: 'Criar conta com cadastro opcional de empresa em uma transação',
  })
  @ApiCreatedResponse({ type: ReferenciaCadastroDto })
  @ApiConflictResponse({
    description: 'Cadastro em duplicidade ou documentos atualizados',
  })
  @ApiServiceUnavailableResponse({
    description: 'Documentos legais aguardam publicação',
  })
  cadastrar(@Body() dto: CadastroPublicoDto) {
    return this.cadastro.cadastrar(dto);
  }

  @Post('convites/consultar')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consultar se um convite é válido e requer ativação de conta',
  })
  @ApiOkResponse({ type: ConviteVisivelDto })
  @ApiNotFoundResponse({
    description: 'Convite inválido, expirado ou utilizado',
  })
  consultarConvite(@Body() dto: TokenConviteDto) {
    return this.cadastro.consultarConvite(dto.token);
  }

  @Post('convites/ativar')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Aceitar convite e, para conta pendente, definir senha e confirmar documentos',
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({
    description: 'Convite inválido, expirado ou utilizado',
  })
  @ApiConflictResponse({ description: 'Documentos atualizados' })
  @ApiServiceUnavailableResponse({
    description: 'Documentos legais aguardam publicação',
  })
  ativar(@Body() dto: AtivarConviteDto) {
    return this.cadastro.ativar(dto);
  }

  @Get('conta')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: {
        id: { type: 'integer' },
        role: { type: 'string', enum: Object.values(Role) },
      },
    },
  })
  conta(@Req() req: RequisicaoAutenticada) {
    return { id: req.user.id, role: req.user.role };
  }

  @Get('conta/documentos')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ContaDocumentosDto })
  situacao(@Req() req: RequisicaoAutenticada) {
    return this.documentos.situacao(req.user.id);
  }

  @Post('conta/documentos')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Documentos atualizados' })
  confirmar(
    @Req() req: RequisicaoAutenticada,
    @Body() dto: ConfirmarDocumentosDto,
  ) {
    return this.documentos.confirmarNaConta(req.user.id, dto);
  }

  @Get('admin/cadastros/usuarios')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOkResponse({ type: [UsuarioPainelDto] })
  usuariosDoPainel() {
    return this.cadastro.usuariosDoPainel();
  }

  @Get('admin/cadastros/usuarios/:id/vinculos')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Listar empresas vinculadas a um usuário pelo painel',
  })
  @ApiOkResponse({ type: [EmpresaVinculadaDto] })
  empresasDoUsuario(@Param('id', ParseIntPipe) id: number) {
    return this.cadastro.empresasDoUsuario(id);
  }

  @Post('admin/cadastros')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary:
      'Relacionar usuário e empresa, criando cada registro quando informado',
  })
  @ApiCreatedResponse({ type: ConviteResultadoDto })
  @ApiForbiddenResponse({ description: 'Requer administrador da plataforma' })
  @ApiConflictResponse({
    description: 'Usuário, empresa ou vínculo já cadastrado',
  })
  cadastrarNoPainel(
    @Req() req: RequisicaoAutenticada,
    @Body() dto: CadastroPainelDto,
  ) {
    return this.cadastro.cadastrarNoPainel(req.user, dto);
  }
}

@ApiTags('Empresas e vínculos')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({ description: 'Sessão inválida ou expirada' })
@ApiForbiddenResponse({
  description: 'Requer papel global ou vínculo empresarial ativo com permissão',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('empresas')
export class EmpresasController {
  constructor(
    private readonly empresas: EmpresasService,
    private readonly cadastro: CadastroService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Listar empresas acessíveis pelo usuário autenticado',
  })
  @ApiOkResponse({ type: [EmpresaVisivelDto] })
  listar(@Req() req: RequisicaoAutenticada) {
    return this.empresas.listar(req.user);
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: 'Cadastrar empresa avulsa pela administração da plataforma',
  })
  @ApiCreatedResponse({ type: EmpresaVisivelDto })
  criar(@Body() dto: EmpresaDto) {
    return this.empresas.criarAvulsa(dto);
  }

  @Get(':empresaId')
  @ApiOperation({
    summary: 'Consultar a empresa com campos limitados ao papel do usuário',
  })
  @ApiOkResponse({ type: EmpresaVisivelDto })
  consultar(
    @Req() req: RequisicaoAutenticada,
    @Param('empresaId', ParseIntPipe) empresaId: number,
  ) {
    return this.empresas.consultar(req.user, empresaId);
  }

  @Patch(':empresaId')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Editar cadastro da empresa. Apenas administrador global altera o status',
  })
  @ApiNoContentResponse()
  atualizar(
    @Req() req: RequisicaoAutenticada,
    @Param('empresaId', ParseIntPipe) empresaId: number,
    @Body() dto: AlterarEmpresaDto,
  ) {
    return this.empresas.atualizar(req.user, empresaId, dto);
  }

  @Get(':empresaId/vinculos')
  @ApiOperation({
    summary: 'Listar vínculos como administrador da empresa ou da plataforma',
  })
  @ApiOkResponse({ type: [VinculoVisivelDto] })
  listarVinculos(
    @Req() req: RequisicaoAutenticada,
    @Param('empresaId', ParseIntPipe) empresaId: number,
  ) {
    return this.empresas.listarVinculos(req.user, empresaId);
  }

  @Patch(':empresaId/vinculos/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Alterar papel ou status de um vínculo da empresa' })
  @ApiNoContentResponse()
  atualizarVinculo(
    @Req() req: RequisicaoAutenticada,
    @Param('empresaId', ParseIntPipe) empresaId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AlterarVinculoDto,
  ) {
    return this.empresas.atualizarVinculo(req.user, empresaId, id, dto);
  }

  @Post(':empresaId/convites')
  @ApiOperation({ summary: 'Convidar membro para a empresa por e-mail' })
  @ApiCreatedResponse({ type: ConviteResultadoDto })
  convidar(
    @Req() req: RequisicaoAutenticada,
    @Param('empresaId', ParseIntPipe) empresaId: number,
    @Body() dto: ConvidarMembroDto,
  ) {
    return this.cadastro.convidar(req.user, empresaId, dto);
  }

  @Post(':empresaId/vinculos/:id/convite')
  @ApiOperation({
    summary: 'Reenviar convite pendente e invalidar o link anterior',
  })
  @ApiCreatedResponse({ type: ConviteResultadoDto })
  reenviar(
    @Req() req: RequisicaoAutenticada,
    @Param('empresaId', ParseIntPipe) empresaId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.cadastro.reenviar(req.user, empresaId, id);
  }
}
