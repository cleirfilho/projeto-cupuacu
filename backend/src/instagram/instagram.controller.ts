import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { RequireInstagramPermission } from './instagram.permissions';
import {
  InstagramAccountUpdate,
  InstagramBulkUpdate,
  InstagramPostIds,
  InstagramPostsQuery,
  InstagramPostUpdate,
  InstagramSettingsUpdate,
} from './instagram.dto';
import { InstagramService, oauthStateLifetime } from './instagram.service';

const callbackPath = '/api/instagram/oauth/callback';
const cookie = 'instagram_oauth_state';

@ApiTags('Instagram — administração')
@ApiBearerAuth('access-token')
@ApiResponse({ status: 400, description: 'Dados da requisição inválidos.' })
@ApiResponse({ status: 401, description: 'Autenticação necessária.' })
@ApiResponse({
  status: 403,
  description: 'Operação restrita a administradores.',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/instagram')
export class InstagramAdminController {
  constructor(
    private readonly instagram: InstagramService,
    private readonly config: ConfigService,
  ) {}

  @Get('accounts')
  @RequireInstagramPermission('viewAccounts')
  @ApiOperation({ summary: 'Visualizar contas vinculadas' })
  accounts() {
    return this.instagram.listAccounts();
  }

  @Post('accounts/connect')
  @RequireInstagramPermission('connectAccounts')
  @ApiOperation({
    summary: 'Vincular uma conta profissional via Instagram Login',
  })
  @ApiResponse({
    status: 503,
    description: 'Credenciais da integração indisponíveis.',
  })
  connect(@Res({ passthrough: true }) response: Response) {
    return this.begin(response);
  }

  @Post('accounts/:id/reconnect')
  @RequireInstagramPermission('connectAccounts')
  @ApiOperation({ summary: 'Renovar a autorização de uma conta vinculada' })
  reconnect(
    @Param('id', ParseIntPipe) id: number,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.begin(response, id);
  }

  private async begin(response: Response, id?: number) {
    const { state, authorization } = await this.instagram.connect(id);
    response.setHeader('Cache-Control', 'no-store');
    response.cookie(cookie, state, {
      httpOnly: true,
      secure:
        this.config
          .get<string>('INSTAGRAM_REDIRECT_URI')
          ?.startsWith('https:') ?? true,
      sameSite: 'lax',
      path: callbackPath,
      maxAge: oauthStateLifetime,
    });
    return { authorization };
  }

  @Get('accounts/:id')
  @RequireInstagramPermission('viewAccounts')
  account(@Param('id', ParseIntPipe) id: number) {
    return this.instagram.account(id);
  }

  @Patch('accounts/:id')
  @RequireInstagramPermission('manageAccounts')
  updateAccount(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: InstagramAccountUpdate,
  ) {
    return this.instagram.updateAccount(id, body.isActive);
  }

  @Post('accounts/:id/sync')
  @HttpCode(200)
  @RequireInstagramPermission('syncPosts')
  @ApiResponse({
    status: 409,
    description: 'Conta inativa ou sincronização em execução.',
  })
  @ApiResponse({
    status: 503,
    description:
      'Falha temporária, limite de requisições ou reconexão necessária.',
  })
  sync(@Param('id', ParseIntPipe) id: number) {
    return this.instagram.sync(id);
  }

  @Delete('accounts/:id')
  @HttpCode(204)
  @RequireInstagramPermission('disconnectAccounts')
  unlink(@Param('id', ParseIntPipe) id: number) {
    return this.instagram.unlink(id);
  }

  @Get('posts')
  @RequireInstagramPermission('managePosts')
  @ApiOperation({ summary: 'Filtrar publicações com paginação de 24 itens' })
  @ApiResponse({
    status: 200,
    schema: {
      example: {
        items: [],
        page: 1,
        pageSize: 24,
        total: 0,
        accounts: 0,
        allPosts: 0,
        selected: 0,
      },
    },
  })
  posts(@Query() query: InstagramPostsQuery) {
    return this.instagram.listPosts(query);
  }

  @Get('posts/selection')
  @RequireInstagramPermission('managePosts')
  selection() {
    return this.instagram.selection();
  }

  @Patch('posts/bulk')
  @HttpCode(204)
  @RequireInstagramPermission('managePosts')
  bulk(@Body() body: InstagramBulkUpdate) {
    return this.instagram.updatePosts(body.ids, {
      showOnWebsite: body.showOnWebsite,
    });
  }

  @Patch('posts/reorder')
  @HttpCode(204)
  @RequireInstagramPermission('managePosts')
  @ApiResponse({
    status: 409,
    description: 'A seleção foi alterada desde a última leitura.',
  })
  reorder(@Body() body: InstagramPostIds) {
    return this.instagram.reorder(body.ids);
  }

  @Get('posts/:id')
  @RequireInstagramPermission('managePosts')
  post(@Param('id', ParseIntPipe) id: number) {
    return this.instagram.post(id);
  }

  @Patch('posts/:id')
  @RequireInstagramPermission('managePosts')
  updatePost(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: InstagramPostUpdate,
  ) {
    return this.instagram.updatePost(id, body);
  }

  @Get('settings')
  @RequireInstagramPermission('manageSettings')
  settings() {
    return this.instagram.getSettings();
  }

  @Patch('settings')
  @RequireInstagramPermission('manageSettings')
  updateSettings(@Body() body: InstagramSettingsUpdate) {
    return this.instagram.updateSettings(body);
  }
}

@ApiTags('Instagram — público')
@Controller()
export class InstagramController {
  constructor(private readonly instagram: InstagramService) {}

  @Get('instagram/oauth/callback')
  @ApiOperation({ summary: 'Concluir OAuth e retornar ao painel (302)' })
  @ApiResponse({
    status: 302,
    description: 'Redireciona para o painel com o resultado da autorização.',
  })
  async callback(@Req() request: Request, @Res() response: Response) {
    const { state, code } = request.query;
    const browserState = request.headers.cookie?.match(
      /(?:^|;\s*)instagram_oauth_state=([\w-]+)/,
    )?.[1];
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.clearCookie(cookie, { path: callbackPath });
    let status = 'connected';
    try {
      await this.instagram.callback(
        typeof state === 'string' ? state : undefined,
        browserState,
        typeof code === 'string' ? code : undefined,
      );
    } catch {
      status = 'error';
    }
    response.redirect('/admin/instagram?oauth=' + status);
  }

  @Get('public/instagram/feed')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Obter somente as publicações selecionadas e disponíveis no site',
  })
  feed() {
    return this.instagram.feed();
  }
}
