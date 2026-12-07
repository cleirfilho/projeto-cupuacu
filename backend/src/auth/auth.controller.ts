import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { User } from '../users/user.entity';
import { UserService } from '../users/user.service';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { TokenResponseDto } from './dto/token-response.dto';
import { PasswordResetService } from './password-reset.service';

interface AuthenticatedRequest {
  user: {
    id: number;
  };
}

@Controller('auth')
@ApiTags('Autenticação')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly userService: UserService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Post('login')
  @ApiOperation({ summary: 'Autenticar usuário' })
  @ApiOkResponse({ type: TokenResponseDto })
  @ApiUnauthorizedResponse({ description: 'E-mail ou senha inválidos' })
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Solicitar link de recuperação de senha' })
  @ApiNoContentResponse({
    description:
      'Solicitação recebida, independentemente da existência da conta',
  })
  @ApiBadRequestResponse({ description: 'E-mail inválido' })
  @ApiServiceUnavailableResponse({
    description: 'Recuperação de senha indisponível',
  })
  forgotPassword(@Body() { email }: ForgotPasswordDto) {
    return this.passwordReset.solicitar(email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Redefinir senha com o link de recuperação' })
  @ApiNoContentResponse({ description: 'Senha redefinida' })
  @ApiBadRequestResponse({
    description: 'Link inválido ou expirado, ou nova senha inválida',
  })
  resetPassword(@Body() { token, senha }: ResetPasswordDto) {
    return this.passwordReset.redefinir(token, senha);
  }

  @Post('refresh')
  @ApiOperation({ summary: 'Renovar tokens de autenticação' })
  @ApiOkResponse({ type: TokenResponseDto })
  @ApiUnauthorizedResponse({
    description: 'Refresh token inválido ou expirado',
  })
  refresh(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.authService.refresh(refreshTokenDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Consultar usuário autenticado' })
  @ApiOkResponse({ type: User })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado',
  })
  me(@Request() request: AuthenticatedRequest) {
    return this.userService.findActiveById(request.user.id);
  }
}
