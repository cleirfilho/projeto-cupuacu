import { createHmac } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { prepararEmailDeConta } from '../common/email/email-de-conta';
import { developmentJwtSecrets } from '../common/environment';
import { User } from '../users/user.entity';
import { UserService } from '../users/user.service';

const audience = 'password-reset';

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  // ponytail: intervalo por conta nesta instância. Compartilhar o limite se a API passar a usar réplicas.
  private readonly enviosRecentes = new Set<number>();

  constructor(
    private readonly users: UserService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async solicitar(email: string) {
    const enviar = prepararEmailDeConta(
      this.config,
      '/redefinir-senha',
      this.config.get<string>('CONTACT_FROM'),
    );
    if (!enviar) {
      this.logger.warn(
        'Configuração de e-mail de recuperação incompleta ou inválida.',
      );
      throw new ServiceUnavailableException(
        'Recuperação de senha indisponível no momento.',
      );
    }

    const user = await this.users.findByEmailWithPassword(email);
    if (
      !user?.ativo ||
      user.pendenteAtivacao ||
      this.enviosRecentes.has(user.id)
    )
      return;

    const token = this.jwt.sign(
      { sub: user.id },
      {
        secret: this.chave(user),
        audience,
        expiresIn: '30m',
        algorithm: 'HS256',
      },
    );
    this.enviosRecentes.add(user.id);
    void enviar(
      user.email.trim(),
      token,
      'Redefinição de senha do Kupuassu',
      'Abra o link para escolher uma nova senha. Ele expira em 30 minutos e só pode ser usado uma vez. Se você não pediu a troca, ignore este e-mail.',
    )
      .catch(() =>
        this.logger.warn(
          'O provedor de e-mail não confirmou o envio do link de recuperação.',
        ),
      )
      .finally(() => {
        setTimeout(() => this.enviosRecentes.delete(user.id), 60_000).unref();
      });
  }

  async redefinir(token: string, senha: string) {
    const invalido = () =>
      new BadRequestException('Link inválido ou expirado.');
    let id: number | undefined;
    try {
      id = this.jwt.decode<{ sub?: number }>(token)?.sub;
    } catch {
      throw invalido();
    }
    if (id === undefined || !Number.isSafeInteger(id) || id < 1)
      throw invalido();

    const user = await this.users.findActiveWithPassword(id);
    if (!user) throw invalido();
    try {
      this.jwt.verify(token, {
        secret: this.chave(user),
        audience,
        algorithms: ['HS256'],
      });
    } catch {
      throw invalido();
    }

    if (!(await this.users.resetPassword(user, senha))) throw invalido();
  }

  private chave(user: User) {
    return createHmac(
      'sha256',
      this.config.get('JWT_SECRET', developmentJwtSecrets.JWT_SECRET),
    )
      .update(JSON.stringify([audience, user.uuid, user.email, user.senha]))
      .digest('hex');
  }
}
