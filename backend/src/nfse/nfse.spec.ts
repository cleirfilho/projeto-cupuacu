import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { constants, runInThisContext } from 'node:vm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { Role } from '../common/enums/role.enum';
import { TipoPessoa } from '../common/enums/tipo-pessoa.enum';
import { UserService } from '../users/user.service';
import { abrirCertificado } from './nfse.crypto';
import { carregarSdk } from './nfse.sdk';

jest.mock('./nfse.sdk', () => {
  const vm: typeof import('node:vm') = jest.requireActual('node:vm');
  return {
    carregarSdk: vm.runInThisContext('() => import("@useinvio/nfse-sdk")', {
      importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
    }),
    carregarLibXml: vm.runInThisContext('() => import("libxml2-wasm")', {
      importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
    }),
  };
});

const importarTestes = runInThisContext(
  '() => import("@useinvio/nfse-sdk/testing")',
  {
    importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
  },
) as () => Promise<typeof import('@useinvio/nfse-sdk/testing')>;

describe('NFS-e via HTTP com certificado A1 de teste', () => {
  const env = { ...process.env };
  const cnpj = '12345678000195';
  const fiscal = {
    habilitada: true,
    producao: false,
    municipio: '3550308',
    serie: '1601',
    simples: '1',
    regime: '0',
  };
  let pasta: string;
  let app: INestApplication;
  let api: ReturnType<typeof request>;
  let db: DataSource;
  let admin: string;
  let cliente: string;
  let vizinho: string;
  let sdkTeste: Awaited<ReturnType<typeof importarTestes>>;
  let sef: ReturnType<
    Awaited<ReturnType<typeof importarTestes>>['installMockSefin']
  >;
  const path = '/api/nfse/1/';
  const encryptionKey = 'a'.repeat(64);
  const nota = () => ({
    operacao: randomUUID(),
    competencia: new Date().toISOString().slice(0, 10),
    codigoServico: '010201',
    descricao: 'Desenvolvimento de software',
    localPrestacao: fiscal.municipio,
    valor: '1500.00',
    iss: '1',
    retencao: '1',
    totalFederal: '0.00',
    totalEstadual: '0.00',
    totalMunicipal: '5.00',
  });

  beforeAll(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'cupuacu-nfse-'));
    Object.assign(process.env, {
      DATABASE_PATH: join(pasta, 'teste.sqlite'),
      BLOG_MEDIA_PATH: join(pasta, 'media'),
      ADMIN_INITIAL_PASSWORD: 'Admin@123',
      NFSE_ENCRYPTION_KEY: encryptionKey,
    });
    sdkTeste = await importarTestes();
    await carregarSdk();
    // A aplicação valida os dois XSD oficiais. O transporte simulado verifica a
    // assinatura, mas seu XSD embutido antecede o finNFSe da homologação atual.
    sef = sdkTeste.installMockSefin({ skipXsd: true });
    sef.route('GET', /^\/parametrizacao\/3550308\/convenio$/, () => ({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        parametrosConvenio: { aderenteEmissorNacional: 1 },
      }),
    }));
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    api = request(app.getHttpServer() as Server);
    db = module.get(DataSource);
    const login = async (email: string, senha: string) =>
      (await api.post('/api/auth/login').send({ email, senha }).expect(201))
        .body.accessToken as string;
    admin = await login('admin@cupuacu.local', 'Admin@123');
    const tokens: string[] = [];
    for (const id of [1, 2]) {
      const email = 'cliente' + id + '@example.test';
      await module.get(UserService).create({
        tipoPessoa: TipoPessoa.FISICA,
        nome: 'Cliente ' + id,
        email,
        role: Role.USUARIO,
        senha: 'Cliente@12345',
      });
      await db.query(
        "INSERT INTO empresas(id,cnpj,razaoSocial,endereco) VALUES(?,?,?,'{}')",
        [id, id === 1 ? cnpj : '00000000000191', 'Empresa ' + id],
      );
      await db.query(
        "INSERT INTO usuarios_empresas(empresaId,usuarioId,papel,status) SELECT ?,id,'ADMINISTRADOR','ATIVO' FROM users WHERE email=?",
        [id, email],
      );
      tokens.push(await login(email, 'Cliente@12345'));
    }
    [cliente, vizinho] = tokens;
  }, 30000);

  afterAll(async () => {
    sef?.restore();
    await app?.close();
    if (pasta) await rm(pasta, { recursive: true, force: true });
    process.env = env;
  });

  function cadastrar(pfx: Buffer, senha: string) {
    return api
      .post(path + 'certificados')
      .auth(admin, { type: 'bearer' })
      .field('senha', senha)
      .attach('arquivo', pfx, 'teste.pfx');
  }

  it('valida, cifra e restringe o acesso a certificados e à configuração', async () => {
    const certificado = sdkTeste.createTestCertificate({ cnpj });
    const vencido = sdkTeste.createTestCertificate({ cnpj, validDays: -2 });
    const outro = sdkTeste.createTestCertificate({ cnpj: '00000000000191' });
    try {
      await api
        .patch(path + 'configuracoes')
        .auth(cliente, { type: 'bearer' })
        .send(fiscal)
        .expect(403);
      await api
        .patch(path + 'configuracoes')
        .auth(admin, { type: 'bearer' })
        .send(fiscal)
        .expect(200);
      await cadastrar(certificado.pfx, 'incorreta').expect(400);
      await cadastrar(vencido.pfx, vencido.password).expect(400);
      await cadastrar(outro.pfx, outro.password).expect(400);
      const { body } = await cadastrar(
        certificado.pfx,
        certificado.password,
      ).expect(201);
      expect(body[0]).not.toHaveProperty('envelope');
      expect(body[0]).not.toHaveProperty('senha');
      const [registro] = await db.query(
        'SELECT envelope FROM nfse_certificados WHERE empresa=1',
      );
      expect(registro.envelope).not.toContain(
        certificado.pfx.toString('base64'),
      );
      expect(abrirCertificado(1, registro.envelope, encryptionKey).pfx).toEqual(
        certificado.pfx,
      );
      expect(() =>
        abrirCertificado(2, registro.envelope, encryptionKey),
      ).toThrow();
      await api
        .get(path + 'certificados')
        .auth(cliente, { type: 'bearer' })
        .expect(403);
      await api
        .get(path + 'documentos')
        .auth(vizinho, { type: 'bearer' })
        .expect(403);
    } finally {
      for (const teste of [certificado, vencido, outro])
        teste.certificate.destroy();
    }
  });

  it('assina e valida a DPS, transmite uma vez e mantém o faturamento restrito fora do financeiro', async () => {
    const dados = nota();
    const previa = await api
      .post(path + 'validar')
      .auth(cliente, { type: 'bearer' })
      .send(dados)
      .expect((r) => {
        if (r.status !== 201) throw new Error(JSON.stringify(r.body));
      });
    expect(previa.body.xml).toContain('<infDPS');
    const post = () =>
      api
        .post(path + 'emitir')
        .auth(cliente, { type: 'bearer' })
        .send(dados)
        .expect(201);
    const [a, b] = await Promise.all([post(), post()]);
    expect(a.body.id).toBe(b.body.id);
    const id = a.body.id;
    const { body } = await api
      .get(path + 'documentos/' + id)
      .auth(cliente, { type: 'bearer' })
      .expect(200);
    expect(body).toMatchObject({ estado: 'AUTORIZADA', ambiente: 'restrita' });
    expect(sef.notas.size).toBe(1);
    await api
      .get(path + 'documentos/' + id + '/xml')
      .auth(vizinho, { type: 'bearer' })
      .expect(403);
    const xml = await api
      .get(path + 'documentos/' + id + '/xml')
      .auth(cliente, { type: 'bearer' })
      .expect(200);
    expect(xml.text).toContain('<NFSe');
    const indicadores = await api
      .get(path + 'dashboard')
      .auth(cliente, { type: 'bearer' })
      .expect(200);
    expect(indicadores.body[0]).toMatchObject({ faturamentoCentavos: 0 });
    const cancelada = await api
      .post(path + 'documentos/' + id + '/cancelar')
      .auth(cliente, { type: 'bearer' })
      .send({ motivo: '1', justificativa: 'Erro no documento de teste' })
      .expect(201);
    expect(cancelada.body.estado).toBe('CANCELADA');
  });

  it('separa as sequências, exige confirmação de produção e recupera após timeout sem retransmitir', async () => {
    const config = { ...fiscal, producao: true };
    await api
      .patch(path + 'configuracoes')
      .auth(admin, { type: 'bearer' })
      .send(config)
      .expect(400);
    await api
      .patch(path + 'configuracoes')
      .auth(admin, { type: 'bearer' })
      .send({ ...config, confirmarProducao: true })
      .expect(200);
    await api
      .post(path + 'emitir')
      .auth(cliente, { type: 'bearer' })
      .send(nota())
      .expect(400);
    await api
      .post(path + 'simular')
      .auth(cliente, { type: 'bearer' })
      .send(nota())
      .expect(403);
    const simulacao = await api
      .post(path + 'simular')
      .auth(admin, { type: 'bearer' })
      .send(nota())
      .expect(201);
    expect(simulacao.body).toMatchObject({
      ambiente: 'restrita',
      estado: 'AUTORIZADA',
    });
    // O mock do SDK usa um único mapa de DPS. Separe a instância ao trocar de SEFIN.
    sef.restore();
    sef = sdkTeste.installMockSefin({ skipXsd: true });
    const dados = { ...nota(), confirmarProducao: true };
    sef.route('GET', /^\/parametrizacao\/3550308\/convenio$/, () => {
      sef.dropResponseNext();
      return {
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          parametrosConvenio: { aderenteEmissorNacional: 1 },
        }),
      };
    });
    const incerta = await api
      .post(path + 'emitir')
      .auth(cliente, { type: 'bearer' })
      .send(dados)
      .expect(201);
    expect(incerta.body).toMatchObject({
      ambiente: 'producao',
      estado: 'AGUARDANDO_CONFIRMACAO',
    });
    const recuperada = await api
      .post(path + 'documentos/' + incerta.body.id + '/consultar')
      .auth(cliente, { type: 'bearer' })
      .expect(201);
    expect(recuperada.body.estado).toBe('AUTORIZADA');
    expect(
      sef.requests.filter(
        (r) =>
          r.method === 'POST' &&
          r.path.endsWith('/nfse') &&
          r.host === 'sefin.nfse.gov.br',
      ),
    ).toHaveLength(1);
    expect(
      await db.query(
        'SELECT ambiente,ultimo FROM nfse_sequencias ORDER BY ambiente',
      ),
    ).toEqual([
      { ambiente: 'producao', ultimo: 1 },
      { ambiente: 'restrita', ultimo: 2 },
    ]);
  });

  it('vincula a substituta à nota original e bloqueia envios de homologação por e-mail', async () => {
    sef.restore();
    sef = sdkTeste.installMockSefin({ skipXsd: true });
    const original = await api
      .post(path + 'simular')
      .auth(admin, { type: 'bearer' })
      .send(nota())
      .expect(201);
    expect(original.body.estado).toBe('AUTORIZADA');
    const id = String(original.body.id);
    await api
      .post(path + 'documentos/' + id + '/enviar-email')
      .auth(admin, { type: 'bearer' })
      .expect(400);
    const dados = { ...nota(), motivoSubstituicao: '99' };
    const substituta = await api
      .post(path + 'documentos/' + id + '/substituir')
      .auth(admin, { type: 'bearer' })
      .send(dados)
      .expect(201);
    expect(substituta.body).toMatchObject({
      estado: 'AUTORIZADA',
      ambiente: 'restrita',
      substitui: original.body.id,
    });
    const atualizada = await api
      .get(path + 'documentos/' + id)
      .auth(cliente, { type: 'bearer' })
      .expect(200);
    expect(atualizada.body.estado).toBe('SUBSTITUIDA');
    const avisos = await api
      .get(path + 'avisos')
      .auth(admin, { type: 'bearer' })
      .expect(200);
    expect(avisos.body).toContainEqual(
      expect.objectContaining({
        mensagem: 'NFS-e substituída. Documento #' + id + '.',
      }),
    );
    const buscar = () =>
      api
        .post(path + 'adn/sincronizar?homologacao=true')
        .auth(admin, { type: 'bearer' })
        .expect(201);
    const lote = await buscar();
    expect(lote.body).toEqual({ ambiente: 'restrita', ultimo: 2, total: 2 });
    const repetido = await buscar();
    expect(repetido.body).toEqual({
      ambiente: 'restrita',
      ultimo: 2,
      total: 0,
    });
    await api
      .get(path + 'adn?homologacao=true')
      .auth(cliente, { type: 'bearer' })
      .expect(403);
    await api
      .get('/api/nfse/0/documentos')
      .auth(cliente, { type: 'bearer' })
      .expect(403);
    const lista = await api
      .get('/api/nfse/0/documentos')
      .query({ busca: cnpj, estado: 'SUBSTITUIDA' })
      .auth(admin, { type: 'bearer' })
      .expect(200);
    expect(lista.body).toHaveLength(1);
  });

  it('valida um tomador estrangeiro e permite retomar rascunho parcial', async () => {
    const dados = nota();
    const rascunho = await api
      .post(path + 'rascunhos')
      .auth(cliente, { type: 'bearer' })
      .send({ operacao: dados.operacao })
      .expect(201);
    expect(rascunho.body).toMatchObject({
      estado: 'RASCUNHO',
      dados: { operacao: dados.operacao },
    });
    const previa = await api
      .post(path + 'validar')
      .auth(cliente, { type: 'bearer' })
      .send({
        ...dados,
        nomeTomador: 'Cliente de teste no exterior',
        nifTomador: '123456789',
        paisTomador: 'PT',
        cidadeTomador: 'Lisboa',
        estadoTomador: 'Lisboa',
        codigoPostalTomador: '1000-001',
        logradouroTomador: 'Rua de teste',
        numeroTomador: '10',
        bairroTomador: 'Centro',
      })
      .expect((r) => {
        if (r.status !== 201) throw new Error(JSON.stringify(r.body));
      });
    expect(previa.body.xml).toContain('<NIF>123456789</NIF>');
    expect(previa.body.xml).toContain('<cPais>PT</cPais>');
  });
});
