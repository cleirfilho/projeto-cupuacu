import { ConfigService } from '@nestjs/config';
import { compare } from 'bcrypt';
import { DataSource } from 'typeorm';
import { CreateCadastro1785801600000 } from '../cadastro/cadastro.migration';
import { SenhaConvite1796486900000 } from '../cadastro/senha-convite.migration';
import { Role } from '../common/enums/role.enum';
import { User } from './user.entity';
import { UserService } from './user.service';

describe('Criação do administrador na inicialização', () => {
  const email = 'admin@cupuacu.local';
  let database: DataSource;

  beforeEach(async () => {
    database = new DataSource({
      type: 'sqlite',
      database: ':memory:',
      entities: [User],
      migrations: [CreateCadastro1785801600000, SenhaConvite1796486900000],
      migrationsRun: true,
    });
    await database.initialize();
  });

  afterEach(() => database.destroy());

  function users(variables: Record<string, string>) {
    const config = new ConfigService();
    jest.spyOn(config, 'get').mockImplementation((key) => variables[key]);
    return new UserService(database.getRepository(User), config);
  }

  it('insere um único administrador ativo com hash mesmo em inicializações simultâneas', async () => {
    const service = users({ NODE_ENV: 'development' });
    await Promise.all([
      service.onApplicationBootstrap(),
      service.onApplicationBootstrap(),
    ]);

    expect(await service.findAll()).toHaveLength(1);
    const admin = await service.findByEmailWithPassword(email);
    expect(admin).toMatchObject({ email, role: Role.ADMIN, ativo: true });
    expect(await compare('Admin@123', admin?.senha ?? '')).toBe(true);
  });

  it('preserva a senha e o estado da conta existente com um e-mail legado', async () => {
    const service = users({ NODE_ENV: 'development' });
    await service.onApplicationBootstrap();
    const legacyEmail = ' Admin@Cupuacu.Local ';
    await database.getRepository(User).update(
      { email },
      {
        email: legacyEmail,
        role: Role.USUARIO,
        ativo: false,
      },
    );

    await users({
      NODE_ENV: 'development',
      ADMIN_INITIAL_PASSWORD: 'outra-senha-de-teste',
    }).onApplicationBootstrap();

    expect(await service.findAll()).toHaveLength(1);
    const account = await service.findByEmailWithPassword(email);
    expect(account).toMatchObject({
      email: legacyEmail,
      role: Role.USUARIO,
      ativo: false,
    });
    expect(await compare('Admin@123', account?.senha ?? '')).toBe(true);
  });

  it('cria a conta em produção quando a senha inicial é configurada', async () => {
    const service = users({ NODE_ENV: 'production' });
    await service.onApplicationBootstrap();
    expect(await service.findAll()).toHaveLength(0);

    const password = 'senha-inicial-de-teste';
    await users({
      NODE_ENV: 'production',
      ADMIN_INITIAL_PASSWORD: password,
    }).onApplicationBootstrap();

    const admin = await service.findByEmailWithPassword(email);
    expect(admin).toMatchObject({ email, role: Role.ADMIN, ativo: true });
    expect(await compare(password, admin?.senha ?? '')).toBe(true);
  });
});
