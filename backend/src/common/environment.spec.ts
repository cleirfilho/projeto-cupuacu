import { ConfigService } from '@nestjs/config';
import { validateEnvironment } from './environment';

describe('validateEnvironment', () => {
  function validate(variables: Record<string, string>) {
    const config = new ConfigService();
    jest
      .spyOn(config, 'get')
      .mockImplementation((key, fallback) => variables[key] ?? fallback);
    return validateEnvironment(config);
  }

  it('mantém os padrões de desenvolvimento sem credenciais de integração', () => {
    expect(() => validate({ NODE_ENV: 'development' })).not.toThrow();
  });

  it('informa quando a porta configurada é inválida', () => {
    expect(() => validate({ PORT: 'invalida' })).toThrow('PORT');
  });

  it('exige segredos JWT próprios e distintos em produção', () => {
    const config = {
      NODE_ENV: 'production',
      JWT_SECRET: 'segredo-de-teste-acesso',
    };
    expect(() => validate({ NODE_ENV: 'production' })).toThrow('JWT_SECRET');
    expect(() => validate({ ...config, JWT_SECRET: 'change-me' })).toThrow(
      'JWT_SECRET',
    );
    expect(() => validate(config)).toThrow('JWT_REFRESH_SECRET');
    expect(() =>
      validate({ ...config, JWT_REFRESH_SECRET: config.JWT_SECRET }),
    ).toThrow('JWT_REFRESH_SECRET');
    expect(() =>
      validate({ ...config, JWT_REFRESH_SECRET: 'segredo-de-teste-renovacao' }),
    ).not.toThrow();
  });
});
