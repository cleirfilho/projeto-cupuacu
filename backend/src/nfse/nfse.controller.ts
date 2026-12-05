import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseIntPipe,
  ParseEnumPipe,
  Patch,
  Post,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { AtorCadastro } from '../cadastro/empresas.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  CancelarNfseDto,
  CertificadoNfseDto,
  ConfigNfseDto,
  FiltrosNfseDto,
  NotaNfseDto,
  RascunhoNfseDto,
  ReferenciaNfseDto,
  SubstituirNfseDto,
} from './nfse.dto';
import { NfseService } from './nfse.service';

type Sessao = { user: AtorCadastro };
enum Referencia {
  Tomadores = 'tomadores',
  Servicos = 'servicos',
}

@ApiTags('Notas fiscais')
@ApiBearerAuth('access-token')
@Controller('nfse')
@UseGuards(JwtAuthGuard)
export class NfseController {
  constructor(private readonly nfse: NfseService) {}

  @Get('empresas')
  empresas(@Req() r: Sessao) {
    return this.nfse.empresasDisponiveis(r.user);
  }

  @Get(':empresa/referencias/:tipo')
  @Header('Cache-Control', 'private, no-store')
  referencias(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('tipo', new ParseEnumPipe(Referencia)) tipo: Referencia,
  ) {
    return this.nfse.referencias(r.user, empresa, tipo);
  }

  @Post(':empresa/referencias/:tipo')
  salvarReferencia(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('tipo', new ParseEnumPipe(Referencia)) tipo: Referencia,
    @Body() dados: ReferenciaNfseDto,
  ) {
    return this.nfse.salvarReferencia(r.user, empresa, tipo, dados);
  }

  @Delete(':empresa/referencias/:tipo/:id')
  excluirReferencia(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('tipo', new ParseEnumPipe(Referencia)) tipo: Referencia,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.nfse.excluirReferencia(r.user, empresa, tipo, id);
  }

  @Get(':empresa/configuracoes')
  @Header('Cache-Control', 'private, no-store')
  config(@Req() r: Sessao, @Param('empresa', ParseIntPipe) empresa: number) {
    return this.nfse.configuracao(r.user, empresa);
  }

  @Patch(':empresa/configuracoes')
  @ApiOperation({
    summary: 'Atualiza configurações fiscais como administrador',
  })
  configurar(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Body() dados: ConfigNfseDto,
  ) {
    return this.nfse.configurar(r.user, empresa, dados);
  }

  @Get(':empresa/certificados')
  @Header('Cache-Control', 'private, no-store')
  certificados(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
  ) {
    return this.nfse.certificados(r.user, empresa);
  }

  @Post(':empresa/certificados')
  @ApiOperation({ summary: 'Vincula certificado A1 como administrador' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['arquivo', 'senha'],
      properties: {
        arquivo: { type: 'string', format: 'binary' },
        senha: { type: 'string', format: 'password', writeOnly: true },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('arquivo', {
      limits: { fileSize: 256 * 1024, files: 1, fields: 1 },
    }),
  )
  cadastrarCertificado(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Body() dados: CertificadoNfseDto,
    @UploadedFile() arquivo?: { originalname: string; buffer: Buffer },
  ) {
    if (!arquivo || !/\.(pfx|p12)$/i.test(arquivo.originalname))
      throw new BadRequestException('Selecione um arquivo .pfx ou .p12.');
    return this.nfse.cadastrarCertificado(
      r.user,
      empresa,
      arquivo.buffer,
      dados.senha,
    );
  }

  @Delete(':empresa/certificados/ativo')
  desativar(@Req() r: Sessao, @Param('empresa', ParseIntPipe) empresa: number) {
    return this.nfse.desativarCertificado(r.user, empresa);
  }

  @Post(':empresa/certificados/testar')
  testar(@Req() r: Sessao, @Param('empresa', ParseIntPipe) empresa: number) {
    return this.nfse.testarCertificado(r.user, empresa);
  }

  @Get(':empresa/dashboard')
  @Header('Cache-Control', 'private, no-store')
  dashboard(@Req() r: Sessao, @Param('empresa', ParseIntPipe) empresa: number) {
    return this.nfse.dashboard(r.user, empresa);
  }

  @Get(':empresa/adn')
  @Header('Cache-Control', 'private, no-store')
  adn(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Query('homologacao') homologacao?: string,
  ) {
    return this.nfse.listarAdn(r.user, empresa, homologacao === 'true');
  }

  @Get(':empresa/avisos')
  @Header('Cache-Control', 'private, no-store')
  avisos(@Req() r: Sessao, @Param('empresa', ParseIntPipe) empresa: number) {
    return this.nfse.avisos(r.user, empresa);
  }

  @Post(':empresa/adn/sincronizar')
  sincronizarAdn(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Query('homologacao') homologacao?: string,
  ) {
    return this.nfse.sincronizarAdn(r.user, empresa, homologacao === 'true');
  }

  @Get(':empresa/documentos')
  @Header('Cache-Control', 'private, no-store')
  lista(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Query() filtros: FiltrosNfseDto,
  ) {
    return this.nfse.listar(r.user, empresa, filtros);
  }

  @Post(':empresa/rascunhos')
  rascunho(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Body() dados: RascunhoNfseDto,
  ) {
    return this.nfse.rascunho(r.user, empresa, dados);
  }

  @Post(':empresa/validar')
  @ApiQuery({ name: 'simular', required: false, type: Boolean })
  validar(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Body() dados: NotaNfseDto,
    @Query('simular') simular?: string,
  ) {
    return this.nfse.validar(r.user, empresa, dados, simular === 'true');
  }

  @Post(':empresa/emitir')
  @ApiOperation({
    summary: 'Transmite no ambiente da empresa com identificador idempotente',
  })
  emitir(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Body() dados: NotaNfseDto,
  ) {
    return this.nfse.emitir(r.user, empresa, dados, false);
  }

  @Post(':empresa/simular')
  @ApiOperation({
    summary: 'Transmite em produção restrita como administrador',
  })
  simular(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Body() dados: NotaNfseDto,
  ) {
    return this.nfse.emitir(r.user, empresa, dados, true);
  }

  @Get(':empresa/documentos/:id')
  @Header('Cache-Control', 'private, no-store')
  detalhe(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.nfse.detalhe(r.user, empresa, id);
  }

  @Post(':empresa/documentos/:id/consultar')
  consultar(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.nfse.consultar(r.user, empresa, id);
  }

  @Get(':empresa/documentos/:id/eventos')
  @Header('Cache-Control', 'private, no-store')
  eventos(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.nfse.eventos(r.user, empresa, id);
  }

  @Post(':empresa/documentos/:id/cancelar')
  cancelar(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dados: CancelarNfseDto,
  ) {
    return this.nfse.cancelar(r.user, empresa, id, dados);
  }

  @Post(':empresa/documentos/:id/substituir')
  substituir(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dados: SubstituirNfseDto,
  ) {
    return this.nfse.substituir(r.user, empresa, id, dados);
  }

  @Get(':empresa/documentos/:id/xml')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async xml(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const arquivo = await this.nfse.xml(r.user, empresa, id);
    return new StreamableFile(Buffer.from(arquivo.conteudo), {
      type: 'application/xml',
      disposition: 'attachment; filename="' + arquivo.nome + '"',
    });
  }

  @Get(':empresa/documentos/:id/pdf')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async pdf(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const arquivo = await this.nfse.pdf(r.user, empresa, id);
    return new StreamableFile(arquivo.conteudo, {
      type: 'application/pdf',
      disposition: 'attachment; filename="' + arquivo.nome + '"',
    });
  }

  @Post(':empresa/documentos/:id/enviar-email')
  @ApiOperation({
    summary:
      'Envia XML e DANFSe de produção ao e-mail do tomador gravado no XML',
  })
  email(
    @Req() r: Sessao,
    @Param('empresa', ParseIntPipe) empresa: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.nfse.enviarEmail(r.user, empresa, id);
  }

  @Get(':empresa/transmissoes')
  @Header('Cache-Control', 'private, no-store')
  historico(@Req() r: Sessao, @Param('empresa', ParseIntPipe) empresa: number) {
    return this.nfse.historico(r.user, empresa);
  }
}
