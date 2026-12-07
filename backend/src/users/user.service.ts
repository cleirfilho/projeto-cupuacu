import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { FindOptionsWhere, Not, QueryFailedError, Repository } from 'typeorm';
import { Role } from '../common/enums/role.enum';
import { TipoPessoa } from '../common/enums/tipo-pessoa.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './user.entity';
import { hashPassword } from './password';

@Injectable()
export class UserService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    await this.seedAdmin();
  }

  async create(createUserDto: CreateUserDto) {
    await this.ensureUniqueFields(createUserDto);

    const user = this.userRepository.create({
      ...createUserDto,
      email: createUserDto.email.trim().toLowerCase(),
      cpf: this.optionalValue(createUserDto.cpf),
      cnpj: this.optionalValue(createUserDto.cnpj),
      senha: await hashPassword(createUserDto.senha),
      role: createUserDto.role ?? Role.USUARIO,
      ativo: createUserDto.ativo ?? true,
    });

    const savedUser = await this.userRepository
      .save(user)
      .catch((error: unknown) => this.handleWriteConflict(error));
    return this.findById(savedUser.id);
  }

  findAll() {
    return this.userRepository.find({
      order: {
        criadoEm: 'DESC',
      },
    });
  }

  async findById(id: number) {
    const user = await this.userRepository.findOneBy({ id });
    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }
    return user;
  }

  async findDetalhes(id: number) {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.endereco')
      .where('user.id = :id', { id })
      .getOne();
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return user;
  }

  async findActiveById(id: number) {
    const user = await this.userRepository.findOneBy({
      id,
      ativo: true,
      pendenteAtivacao: false,
    });
    if (!user) {
      throw new NotFoundException('Usuário ativo não encontrado');
    }
    return user;
  }

  findByEmailWithPassword(email: string) {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect(['user.senha', 'user.pendenteAtivacao'])
      .where('LOWER(TRIM(user.email)) = :email', {
        email: email.trim().toLowerCase(),
      })
      .getOne();
  }

  findActiveWithPassword(id: number) {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.senha')
      .where({ id, ativo: true, pendenteAtivacao: false })
      .getOne();
  }

  async resetPassword(user: User, senha: string) {
    // A senha original no filtro permite que apenas uma redefinição simultânea seja aplicada.
    const result = await this.userRepository.update(
      {
        id: user.id,
        uuid: user.uuid,
        email: user.email,
        senha: user.senha,
        ativo: true,
        pendenteAtivacao: false,
      },
      { senha: await hashPassword(senha) },
    );
    return result.affected === 1;
  }

  async update(id: number, updateUserDto: UpdateUserDto) {
    const user = await this.findById(id);
    const pending = await this.userRepository.existsBy({
      id,
      pendenteAtivacao: true,
    });
    if (
      pending &&
      (['email', 'senha', 'role', 'ativo'] as const).some(
        (field) => updateUserDto[field] !== undefined,
      )
    ) {
      throw new ConflictException(
        'A conta precisa ser ativada pelo destinatário do convite.',
      );
    }
    await this.ensureUniqueFields(updateUserDto, id);

    const update = {
      ...updateUserDto,
      email: updateUserDto.email?.trim().toLowerCase(),
      cpf:
        updateUserDto.cpf === undefined
          ? undefined
          : this.optionalValue(updateUserDto.cpf),
      cnpj:
        updateUserDto.cnpj === undefined
          ? undefined
          : this.optionalValue(updateUserDto.cnpj),
      senha: updateUserDto.senha
        ? await hashPassword(updateUserDto.senha)
        : undefined,
    };

    Object.assign(
      user,
      Object.fromEntries(
        Object.entries(update).filter(([, value]) => value !== undefined),
      ),
    );
    await this.userRepository
      .save(user)
      .catch((error: unknown) => this.handleWriteConflict(error));
    return this.findById(user.id);
  }

  async remove(id: number) {
    const user = await this.findById(id);
    await this.userRepository.remove(user).catch((error: unknown) => {
      if (
        error instanceof QueryFailedError &&
        /FOREIGN KEY constraint failed/i.test(error.message)
      ) {
        throw new ConflictException(
          'Esta conta tem registros legais. Desative a conta para preservar o histórico.',
        );
      }
      throw error;
    });
  }

  async updateLastLogin(id: number) {
    await this.userRepository.update(id, { ultimoLogin: new Date() });
  }

  private async seedAdmin() {
    const password =
      this.config.get<string>('ADMIN_INITIAL_PASSWORD') ??
      (this.config.get('NODE_ENV') === 'development' ? 'Admin@123' : undefined);
    if (!password) return;
    const email = 'admin@cupuacu.local';
    const existingAdmin = await this.userRepository
      .createQueryBuilder('user')
      .where('LOWER(TRIM(user.email)) = :email', { email })
      .getExists();
    if (existingAdmin) {
      return;
    }

    const admin = this.userRepository.create({
      tipoPessoa: TipoPessoa.FISICA,
      nome: 'Administrador',
      email,
      senha: await hashPassword(password),
      role: Role.ADMIN,
      ativo: true,
    });
    await this.userRepository.save(admin).catch((error: unknown) => {
      if (
        !(
          error instanceof QueryFailedError &&
          /UNIQUE constraint failed/i.test(error.message)
        )
      )
        throw error;
    });
  }

  private async ensureUniqueFields(
    dto: Partial<CreateUserDto>,
    currentUserId?: number,
  ) {
    const fields: Array<keyof Pick<CreateUserDto, 'email' | 'cpf' | 'cnpj'>> = [
      'email',
      'cpf',
      'cnpj',
    ];

    for (const field of fields) {
      const rawValue = dto[field];
      const value = typeof rawValue === 'string' ? rawValue.trim() : rawValue;
      if (!value) {
        continue;
      }

      const normalizedValue = field === 'email' ? value.toLowerCase() : value;
      const where = {
        [field]: normalizedValue,
        ...(currentUserId ? { id: Not(currentUserId) } : {}),
      } as FindOptionsWhere<User>;
      const existingUser = await this.userRepository.findOneBy(where);

      if (existingUser) {
        throw new ConflictException(`${field.toUpperCase()} já cadastrado`);
      }
    }
  }

  private handleWriteConflict(error: unknown): never {
    if (
      error instanceof QueryFailedError &&
      /UNIQUE constraint failed/i.test(error.message)
    ) {
      if (/email/.test(error.message))
        throw new ConflictException('E-mail já cadastrado');
      if (/users.cpf/.test(error.message))
        throw new ConflictException('CPF já cadastrado');
      if (/users.cnpj/.test(error.message))
        throw new ConflictException('CNPJ já cadastrado');
    }
    throw error;
  }

  private optionalValue(value?: string) {
    return value?.trim() || null;
  }
}
