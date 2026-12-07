import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource, EntityManager, IsNull, MoreThan } from 'typeorm';
import { Role } from '../common/enums/role.enum';
import { TipoPessoa } from '../common/enums/tipo-pessoa.enum';
import { hashPassword } from '../users/password';
import { User } from '../users/user.entity';
import {
  AtivarConviteDto,
  CadastroPainelDto,
  CadastroPublicoDto,
  ConvidarMembroDto,
  UsuarioConviteDto,
} from './cadastro.dto';
import {
  ConviteEmpresa,
  Empresa,
  OrigemAceite,
  PapelEmpresa,
  StatusVinculo,
  UsuarioEmpresa,
} from './cadastro.entities';
import { CadastroTransacoes } from './cadastro.transacoes';
import { validarCpf, validarSenha } from './cadastro.validacao';
import { ConviteEmail } from './convite.email';
import { DocumentosService } from './documentos.service';
import {
  AtorCadastro,
  conflitoCadastro,
  EmpresasService,
} from './empresas.service';

const tokenHash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class CadastroService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly transacoes: CadastroTransacoes,
    private readonly empresas: EmpresasService,
    private readonly documentos: DocumentosService,
    private readonly email: ConviteEmail,
  ) {}

  async cadastrar(dto: CadastroPublicoDto) {
    const {
      responsavel,
      empresa,
      mesmoEndereco,
      comoConheceu,
      detalheComoConheceu,
    } = dto;
    const endereco = mesmoEndereco ? responsavel.endereco : empresa?.endereco;
    if (empresa && !endereco)
      throw new BadRequestException('Informe o endereço da empresa.');
    validarCpf(responsavel.cpf);
    validarSenha(dto);
    const senha = await hashPassword(dto.senha);

    return this.transacoes.run(async (manager) => {
      const documentos = await this.documentos.versoesConfirmadas(
        manager,
        dto.documentos,
      );
      const novaEmpresa =
        empresa && endereco
          ? await this.empresas.criar(manager, { ...empresa, endereco }, true)
          : null;
      const usuario = await manager
        .save(
          manager.create(User, {
            ...responsavel,
            tipoPessoa: TipoPessoa.FISICA,
            senha,
            role: Role.USUARIO,
            ativo: true,
            avisosWhatsapp: dto.avisosWhatsapp ?? false,
            comoConheceu,
            detalheComoConheceu:
              comoConheceu === 'OUTRO' ? detalheComoConheceu : null,
          }),
        )
        .catch(conflitoCadastro);
      if (novaEmpresa) {
        await this.criarVinculo(
          manager,
          usuario.id,
          novaEmpresa.id,
          PapelEmpresa.ADMINISTRADOR,
          StatusVinculo.ATIVO,
        );
      }
      await this.documentos.registrar(
        manager,
        usuario.id,
        documentos,
        OrigemAceite.AUTOCADASTRO,
      );
      return { usuarioId: usuario.id, empresaId: novaEmpresa?.id ?? null };
    });
  }

  async usuariosDoPainel() {
    const usuarios = await this.dataSource.manager.find(User, {
      select: [
        'id',
        'nome',
        'razaoSocial',
        'email',
        'ativo',
        'pendenteAtivacao',
        'role',
      ],
      order: { nome: 'ASC', email: 'ASC' },
    });
    return usuarios.map((usuario) => ({
      id: usuario.id,
      nome: usuario.nome ?? usuario.razaoSocial,
      email: usuario.email,
      ativo: usuario.ativo,
      pendente: usuario.pendenteAtivacao,
      role: usuario.role,
    }));
  }

  async empresasDoUsuario(usuarioId: number) {
    const manager = this.dataSource.manager;
    if (!(await manager.existsBy(User, { id: usuarioId }))) {
      throw new NotFoundException('Usuário não encontrado.');
    }
    return manager
      .createQueryBuilder(UsuarioEmpresa, 'vinculo')
      .innerJoinAndMapOne(
        'vinculo.empresa',
        Empresa,
        'empresa',
        'empresa.id = vinculo.empresaId',
      )
      .select([
        'vinculo.id',
        'vinculo.papel',
        'vinculo.status',
        'vinculo.ativadoEm',
        'empresa.id',
        'empresa.cnpj',
        'empresa.razaoSocial',
        'empresa.nomeFantasia',
        'empresa.ativa',
      ])
      .where('vinculo.usuarioId = :usuarioId', { usuarioId })
      .orderBy('empresa.razaoSocial', 'ASC')
      .getMany();
  }

  async cadastrarNoPainel(ator: AtorCadastro, dto: CadastroPainelDto) {
    const {
      usuario: dadosUsuario,
      usuarioId,
      acesso,
      empresa: dadosEmpresa,
      empresaId,
    } = dto;
    if (
      (!dadosUsuario && !usuarioId) ||
      (dadosUsuario && usuarioId) ||
      (!dadosEmpresa && !empresaId) ||
      (dadosEmpresa && empresaId)
    ) {
      throw new BadRequestException(
        'Selecione ou cadastre um usuário e uma empresa.',
      );
    }

    if (acesso) {
      if (!dadosUsuario)
        throw new BadRequestException(
          'Informe a senha inicial apenas para um novo usuário.',
        );
      validarSenha(acesso);
    }
    const senha = dadosUsuario
      ? await hashPassword(acesso?.senha ?? randomBytes(32).toString('hex'))
      : null;
    const resultado = await this.transacoes.run(async (manager) => {
      const empresa = dadosEmpresa
        ? await this.empresas.criar(manager, dadosEmpresa)
        : (await this.empresas.acessar(manager, ator, empresaId ?? 0, true))
            .empresa;
      const usuario =
        dadosUsuario && senha
          ? await this.criarPendente(
              manager,
              dadosUsuario,
              senha,
              Boolean(acesso),
            )
          : await this.buscarUsuario(manager, usuarioId ?? 0);
      const pendente = usuario.pendenteAtivacao;
      if (pendente && !empresa.ativa) {
        throw new ConflictException(
          'Ative a empresa antes de enviar o convite.',
        );
      }
      const vinculo = await this.criarVinculo(
        manager,
        usuario.id,
        empresa.id,
        dto.papel ??
          (dadosEmpresa ? PapelEmpresa.ADMINISTRADOR : PapelEmpresa.MEMBRO),
        pendente ? StatusVinculo.PENDENTE : StatusVinculo.ATIVO,
        ator.id,
      );
      const convite = pendente
        ? await this.emitir(manager, vinculo, usuario, ator.id)
        : null;
      return { vinculo, convite };
    });

    return this.enviar(resultado.vinculo, resultado.convite);
  }

  async convidar(
    ator: AtorCadastro,
    empresaId: number,
    dto: ConvidarMembroDto,
  ) {
    // Reconfirme o vínculo dentro da transação que grava o convite.
    await this.empresas.acessar(this.dataSource.manager, ator, empresaId, true);
    const senhaInutilizavel = await hashPassword(
      randomBytes(32).toString('hex'),
    );
    const resultado = await this.transacoes.run(async (manager) => {
      const { empresa } = await this.empresas.acessar(
        manager,
        ator,
        empresaId,
        true,
      );
      if (!empresa.ativa)
        throw new ConflictException('A empresa está inativa.');
      const existente = await manager
        .createQueryBuilder(User, 'usuario')
        .addSelect('usuario.pendenteAtivacao')
        .where('LOWER(TRIM(usuario.email)) = :email', { email: dto.email })
        .getOne();
      const usuario =
        existente ??
        (await this.criarPendente(
          manager,
          { nome: dto.nome, email: dto.email },
          senhaInutilizavel,
        ));
      if (!usuario.ativo && !usuario.pendenteAtivacao) {
        throw new ConflictException(
          'O destinatário precisa ter uma conta ativa para receber este convite.',
        );
      }
      const vinculo = await this.criarVinculo(
        manager,
        usuario.id,
        empresaId,
        dto.papel ?? PapelEmpresa.MEMBRO,
        StatusVinculo.PENDENTE,
        ator.id,
      );
      return {
        vinculo,
        convite: await this.emitir(manager, vinculo, usuario, ator.id),
      };
    });
    return this.enviar(resultado.vinculo, resultado.convite);
  }

  async reenviar(ator: AtorCadastro, empresaId: number, id: number) {
    const resultado = await this.transacoes.run(async (manager) => {
      const { empresa } = await this.empresas.acessar(
        manager,
        ator,
        empresaId,
        true,
      );
      if (!empresa.ativa)
        throw new ConflictException('A empresa está inativa.');
      const vinculo = await this.empresas.buscarVinculo(manager, {
        id,
        empresaId,
      });
      if (vinculo.ativadoEm) {
        throw new ConflictException(
          'Este vínculo já foi confirmado pelo destinatário.',
        );
      }
      vinculo.status = StatusVinculo.PENDENTE;
      await manager.save(vinculo);
      const usuario = await this.buscarUsuario(manager, vinculo.usuarioId);
      if (!usuario.ativo && !usuario.pendenteAtivacao)
        throw new ConflictException('A conta está inativa.');
      return {
        vinculo,
        convite: await this.emitir(manager, vinculo, usuario, ator.id),
      };
    });
    return this.enviar(resultado.vinculo, resultado.convite);
  }

  async consultarConvite(token: string) {
    const { usuario, empresa } = await this.conviteValido(
      this.dataSource.manager,
      token,
    );
    return {
      empresa: empresa.razaoSocial,
      definirSenha: usuario.pendenteAtivacao && !usuario.senhaDefinidaNoConvite,
      confirmarDocumentos: usuario.pendenteAtivacao,
    };
  }

  async ativar(dto: AtivarConviteDto) {
    const consulta = await this.consultarConvite(dto.token);
    let senha: string | undefined;
    if (consulta.definirSenha) {
      if (!dto.acesso || !dto.documentos) {
        throw new BadRequestException(
          'Defina sua senha e confirme os documentos vigentes.',
        );
      }
      validarSenha(dto.acesso);
      senha = await hashPassword(dto.acesso.senha);
    }

    await this.transacoes.run(async (manager) => {
      const { convite, vinculo, usuario } = await this.conviteValido(
        manager,
        dto.token,
      );
      if (usuario.pendenteAtivacao) {
        if (usuario.senhaDefinidaNoConvite && dto.acesso)
          throw new ConflictException(
            'A senha foi definida pelo administrador. Reabra o convite para continuar.',
          );
        if (!dto.documentos || (!usuario.senhaDefinidaNoConvite && !senha))
          throw new BadRequestException(
            'Confira a senha e confirme os documentos vigentes.',
          );
        const documentos = await this.documentos.versoesConfirmadas(
          manager,
          dto.documentos,
        );
        await manager.update(User, usuario.id, {
          senha,
          ativo: true,
          pendenteAtivacao: false,
          senhaDefinidaNoConvite: false,
        });
        await this.documentos.registrar(
          manager,
          usuario.id,
          documentos,
          OrigemAceite.CONVITE,
        );
      }
      const agora = new Date();
      await manager.update(ConviteEmpresa, convite.id, { utilizadoEm: agora });
      await manager.update(UsuarioEmpresa, vinculo.id, {
        status: StatusVinculo.ATIVO,
        ativadoEm: agora,
      });
    });
  }

  private async conviteValido(manager: EntityManager, token: string) {
    const expirado = () =>
      new NotFoundException('Convite inválido, revogado ou expirado.');
    const convite = await manager.findOneBy(ConviteEmpresa, {
      tokenHash: tokenHash(token),
      utilizadoEm: IsNull(),
      expiraEm: MoreThan(new Date()),
    });
    if (!convite) throw expirado();
    const vinculo = await manager.findOneBy(UsuarioEmpresa, {
      id: convite.vinculoId,
      status: StatusVinculo.PENDENTE,
    });
    if (!vinculo) throw expirado();
    const usuario = await this.buscarUsuario(manager, vinculo.usuarioId);
    const empresa = await manager.findOneBy(Empresa, {
      id: vinculo.empresaId,
      ativa: true,
    });
    if (
      !empresa ||
      usuario.email.trim().toLowerCase() !== convite.email ||
      (!usuario.ativo && !usuario.pendenteAtivacao)
    ) {
      throw expirado();
    }
    return { convite, vinculo, usuario, empresa };
  }

  private async buscarUsuario(manager: EntityManager, id: number) {
    const usuario = await manager
      .createQueryBuilder(User, 'usuario')
      .addSelect(['usuario.pendenteAtivacao', 'usuario.senhaDefinidaNoConvite'])
      .where('usuario.id = :id', { id })
      .getOne();
    if (!usuario) throw new NotFoundException('Usuário não encontrado.');
    return usuario;
  }

  private criarPendente(
    manager: EntityManager,
    dto: UsuarioConviteDto,
    senha: string,
    senhaDefinidaNoConvite = false,
  ) {
    return manager
      .save(
        manager.create(User, {
          ...dto,
          tipoPessoa: TipoPessoa.FISICA,
          ativo: false,
          pendenteAtivacao: true,
          senhaDefinidaNoConvite,
          role: Role.USUARIO,
          senha,
        }),
      )
      .catch(conflitoCadastro);
  }

  private criarVinculo(
    manager: EntityManager,
    usuarioId: number,
    empresaId: number,
    papel: PapelEmpresa,
    status: StatusVinculo,
    iniciadoPorId: number | null = null,
  ) {
    return manager
      .save(
        manager.create(UsuarioEmpresa, {
          usuarioId,
          empresaId,
          papel,
          status,
          iniciadoPorId,
          ativadoEm: status === StatusVinculo.ATIVO ? new Date() : null,
        }),
      )
      .catch(conflitoCadastro);
  }

  private async emitir(
    manager: EntityManager,
    vinculo: UsuarioEmpresa,
    usuario: User,
    enviadoPorId: number,
  ) {
    const email = usuario.email.trim().toLowerCase();
    const token = randomBytes(32).toString('hex');
    const agora = new Date();
    await manager.update(
      ConviteEmpresa,
      {
        vinculoId: vinculo.id,
        utilizadoEm: IsNull(),
        expiraEm: MoreThan(agora),
      },
      { expiraEm: agora },
    );
    await manager.insert(ConviteEmpresa, {
      vinculoId: vinculo.id,
      email,
      tokenHash: tokenHash(token),
      enviadoPorId,
      expiraEm: new Date(agora.getTime() + 48 * 60 * 60 * 1000),
    });
    return { email, token };
  }

  private async enviar(
    vinculo: UsuarioEmpresa,
    convite: { email: string; token: string } | null,
  ) {
    return {
      vinculoId: vinculo.id,
      empresaId: vinculo.empresaId,
      conviteEnviado: convite
        ? await this.email.enviar(convite.email, convite.token)
        : null,
    };
  }
}
