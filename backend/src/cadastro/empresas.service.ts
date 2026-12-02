import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DataSource,
  EntityManager,
  FindOptionsWhere,
  QueryFailedError,
} from 'typeorm';
import { Role } from '../common/enums/role.enum';
import { User } from '../users/user.entity';
import {
  AlterarEmpresaDto,
  AlterarVinculoDto,
  EmpresaDto,
} from './cadastro.dto';
import {
  Empresa,
  PapelEmpresa,
  StatusVinculo,
  UsuarioEmpresa,
} from './cadastro.entities';
import { CadastroTransacoes } from './cadastro.transacoes';
import { validarCnpj } from './cadastro.validacao';

export interface AtorCadastro {
  id: number;
  role: Role;
}

export function conflitoCadastro(error: unknown): never {
  if (
    error instanceof QueryFailedError &&
    /UNIQUE constraint failed/i.test(error.message)
  ) {
    if (/empresas\.cnpj/.test(error.message))
      throw new ConflictException(
        'CNPJ já cadastrado. Solicite acesso ao administrador da empresa.',
      );
    if (/users\.email|users_email_normalizado/.test(error.message))
      throw new ConflictException('E-mail já cadastrado.');
    if (/users\.cpf/.test(error.message))
      throw new ConflictException('CPF já cadastrado.');
    if (/usuarios_empresas\./.test(error.message))
      throw new ConflictException(
        'Já existe um vínculo entre este usuário e esta empresa.',
      );
  }
  throw error;
}

@Injectable()
export class EmpresasService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly transacoes: CadastroTransacoes,
  ) {}

  async criar(manager: EntityManager, dados: EmpresaDto, publico = false) {
    validarCnpj(dados.cnpj);
    if (
      publico &&
      (await manager
        .createQueryBuilder(User, 'usuario')
        .where(
          "UPPER(REPLACE(REPLACE(REPLACE(TRIM(usuario.cnpj), '.', ''), '/', ''), '-', '')) = :cnpj",
          { cnpj: dados.cnpj },
        )
        .getExists())
    ) {
      throw new ConflictException(
        'CNPJ já cadastrado. Solicite acesso ao administrador da empresa.',
      );
    }
    return manager.save(manager.create(Empresa, dados)).catch(conflitoCadastro);
  }

  criarAvulsa(dados: EmpresaDto) {
    return this.transacoes.run((manager) => this.criar(manager, dados));
  }

  async acessar(
    manager: EntityManager,
    ator: AtorCadastro,
    empresaId: number,
    administrar = false,
  ) {
    if (ator.role === Role.ADMIN) {
      const empresa = await manager.findOneBy(Empresa, { id: empresaId });
      if (!empresa) throw new NotFoundException('Empresa não encontrada.');
      return { empresa, podeAdministrar: true };
    }

    const vinculo = await manager.findOneBy(UsuarioEmpresa, {
      empresaId,
      usuarioId: ator.id,
      status: StatusVinculo.ATIVO,
    });
    if (
      !vinculo ||
      (administrar && vinculo.papel !== PapelEmpresa.ADMINISTRADOR)
    ) {
      throw new ForbiddenException('Acesso à empresa não autorizado.');
    }
    const empresa = await manager.findOneBy(Empresa, {
      id: empresaId,
      ativa: true,
    });
    if (!empresa)
      throw new ForbiddenException('Acesso à empresa não autorizado.');
    return {
      empresa,
      podeAdministrar: vinculo.papel === PapelEmpresa.ADMINISTRADOR,
    };
  }

  async listar(ator: AtorCadastro) {
    const query = this.dataSource.manager
      .createQueryBuilder(Empresa, 'empresa')
      .select([
        'empresa.id',
        'empresa.cnpj',
        'empresa.razaoSocial',
        'empresa.nomeFantasia',
        'empresa.ativa',
      ])
      .orderBy('empresa.razaoSocial', 'ASC');
    if (ator.role !== Role.ADMIN) {
      query
        .innerJoin(
          UsuarioEmpresa,
          'vinculo',
          'vinculo.empresaId = empresa.id AND vinculo.usuarioId = :usuario AND vinculo.status = :status',
          { usuario: ator.id, status: StatusVinculo.ATIVO },
        )
        .where('empresa.ativa = :ativa', { ativa: true });
    }
    return query.getMany();
  }

  async consultar(ator: AtorCadastro, empresaId: number) {
    const { empresa, podeAdministrar } = await this.acessar(
      this.dataSource.manager,
      ator,
      empresaId,
    );
    const { id, cnpj, razaoSocial, nomeFantasia, ativa } = empresa;
    const resumo = {
      id,
      cnpj,
      razaoSocial,
      nomeFantasia,
      ativa,
      podeAdministrar,
    };
    return podeAdministrar
      ? {
          ...resumo,
          email: empresa.email,
          telefone: empresa.telefone,
          endereco: empresa.endereco,
        }
      : resumo;
  }

  atualizar(ator: AtorCadastro, empresaId: number, dto: AlterarEmpresaDto) {
    return this.transacoes.run(async (manager) => {
      const { empresa } = await this.acessar(manager, ator, empresaId, true);
      const { ativa, razaoSocial, endereco } = dto;
      if (ativa !== undefined && ator.role !== Role.ADMIN) {
        throw new ForbiddenException(
          'Somente a administração da plataforma pode alterar o status da empresa.',
        );
      }
      if (razaoSocial !== undefined) empresa.razaoSocial = razaoSocial;
      if (endereco !== undefined) empresa.endereco = endereco;
      if (ativa !== undefined) empresa.ativa = ativa;
      if ('nomeFantasia' in dto && dto.nomeFantasia !== undefined)
        empresa.nomeFantasia = dto.nomeFantasia || null;
      if ('email' in dto && dto.email !== undefined)
        empresa.email = dto.email || null;
      if ('telefone' in dto && dto.telefone !== undefined)
        empresa.telefone = dto.telefone || null;
      await manager.save(empresa);
    });
  }

  async listarVinculos(ator: AtorCadastro, empresaId: number) {
    const manager = this.dataSource.manager;
    await this.acessar(manager, ator, empresaId, true);
    const vinculos = (await manager
      .createQueryBuilder(UsuarioEmpresa, 'vinculo')
      .innerJoinAndMapOne(
        'vinculo.usuario',
        User,
        'usuario',
        'usuario.id = vinculo.usuarioId',
      )
      .select([
        'vinculo',
        'usuario.id',
        'usuario.email',
        'usuario.nome',
        'usuario.razaoSocial',
        'usuario.ativo',
      ])
      .addSelect('usuario.pendenteAtivacao')
      .where('vinculo.empresaId = :empresaId', { empresaId })
      .orderBy('vinculo.criadoEm', 'ASC')
      .getMany()) as (UsuarioEmpresa & { usuario: User })[];
    return vinculos.map(({ usuario, ...vinculo }) => ({
      ...vinculo,
      usuario: {
        id: usuario.id,
        nome: usuario.nome ?? usuario.razaoSocial,
        email: usuario.email,
        ativo: usuario.ativo,
        pendente: usuario.pendenteAtivacao,
      },
    }));
  }

  atualizarVinculo(
    ator: AtorCadastro,
    empresaId: number,
    id: number,
    dto: AlterarVinculoDto,
  ) {
    return this.transacoes.run(async (manager) => {
      await this.acessar(manager, ator, empresaId, true);
      const vinculo = await this.buscarVinculo(manager, { id, empresaId });
      if (ator.role !== Role.ADMIN && vinculo.usuarioId === ator.id) {
        throw new ForbiddenException(
          'A alteração do próprio vínculo deve ser feita por outro administrador.',
        );
      }
      if (dto.status === StatusVinculo.ATIVO && !vinculo.ativadoEm) {
        throw new ConflictException(
          'O destinatário precisa aceitar o convite para ativar o vínculo.',
        );
      }
      if (dto.papel) vinculo.papel = dto.papel;
      if (dto.status) vinculo.status = dto.status;
      await manager.save(vinculo);
    });
  }

  async buscarVinculo(
    manager: EntityManager,
    where: FindOptionsWhere<UsuarioEmpresa>,
  ) {
    const vinculo = await manager.findOneBy(UsuarioEmpresa, where);
    if (!vinculo) throw new NotFoundException('Vínculo não encontrado.');
    return vinculo;
  }
}
