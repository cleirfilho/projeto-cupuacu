import { MigrationInterface, QueryRunner } from 'typeorm';
import { PRIVACIDADE_MINUTA, TERMOS_MINUTA } from './documentos-minutas';

export class CreateCadastro1785801600000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    // Instalações anteriores criavam users por sincronização do TypeORM.
    await runner.query(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT, uuid VARCHAR NOT NULL UNIQUE,
      tipoPessoa VARCHAR NOT NULL CHECK (tipoPessoa IN ('FISICA', 'JURIDICA')),
      nome VARCHAR, nomeFantasia VARCHAR, razaoSocial VARCHAR, cpf VARCHAR UNIQUE, cnpj VARCHAR UNIQUE,
      email VARCHAR NOT NULL UNIQUE, telefone VARCHAR, celular VARCHAR, senha VARCHAR NOT NULL,
      ativo BOOLEAN NOT NULL DEFAULT 1, role VARCHAR NOT NULL DEFAULT 'USUARIO' CHECK (role IN ('ADMIN', 'USUARIO')),
      ultimoLogin DATETIME, criadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      atualizadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    const duplicateEmails: unknown[] = await runner.query(
      'SELECT 1 FROM users GROUP BY LOWER(TRIM(email)) HAVING COUNT(*) > 1 LIMIT 1',
    );
    if (duplicateEmails.length) {
      throw new Error(
        'Resolva e-mails legados duplicados após normalização antes de migrar o cadastro.',
      );
    }

    await runner.query(
      'CREATE UNIQUE INDEX users_email_normalizado ON users(LOWER(TRIM(email)))',
    );
    // O login aceita o formato antigo e os tokens existentes continuam válidos.
    await runner.query(
      'ALTER TABLE users ADD COLUMN pendenteAtivacao BOOLEAN NOT NULL DEFAULT 0',
    );
    await runner.query('ALTER TABLE users ADD COLUMN endereco TEXT');
    await runner.query(
      'ALTER TABLE users ADD COLUMN avisosWhatsapp BOOLEAN NOT NULL DEFAULT 0',
    );
    await runner.query('ALTER TABLE users ADD COLUMN comoConheceu VARCHAR');
    await runner.query(
      'ALTER TABLE users ADD COLUMN detalheComoConheceu VARCHAR',
    );

    await runner.query(`CREATE TABLE empresas (
      id INTEGER PRIMARY KEY AUTOINCREMENT, cnpj VARCHAR NOT NULL UNIQUE
        CHECK (LENGTH(cnpj) = 14 AND cnpj NOT GLOB '*[^0-9A-Z]*' AND SUBSTR(cnpj, 13) GLOB '[0-9][0-9]'),
      razaoSocial VARCHAR NOT NULL, nomeFantasia VARCHAR, email VARCHAR, telefone VARCHAR,
      endereco TEXT NOT NULL, ativa BOOLEAN NOT NULL DEFAULT 1,
      criadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      atualizadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await runner.query(`CREATE TABLE usuarios_empresas (
      id INTEGER PRIMARY KEY AUTOINCREMENT, usuarioId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      empresaId INTEGER NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
      papel VARCHAR NOT NULL CHECK (papel IN ('ADMINISTRADOR', 'MEMBRO')),
      status VARCHAR NOT NULL CHECK (status IN ('PENDENTE', 'ATIVO', 'INATIVO')),
      iniciadoPorId INTEGER REFERENCES users(id) ON DELETE SET NULL,
      criadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      atualizadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, ativadoEm DATETIME,
      UNIQUE (usuarioId, empresaId)
    )`);
    await runner.query(
      'CREATE INDEX usuarios_empresas_empresa ON usuarios_empresas(empresaId)',
    );
    await runner.query(`CREATE TABLE convites_empresa (
      id INTEGER PRIMARY KEY AUTOINCREMENT, vinculoId INTEGER NOT NULL REFERENCES usuarios_empresas(id) ON DELETE CASCADE,
      email VARCHAR NOT NULL, tokenHash VARCHAR NOT NULL UNIQUE, expiraEm DATETIME NOT NULL, utilizadoEm DATETIME,
      enviadoPorId INTEGER REFERENCES users(id) ON DELETE SET NULL,
      criadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await runner.query(
      'CREATE INDEX convites_empresa_vinculo ON convites_empresa(vinculoId)',
    );
    await runner.query(`CREATE TABLE documentos_legais (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tipo VARCHAR NOT NULL CHECK (tipo IN ('TERMOS', 'PRIVACIDADE')), versao VARCHAR NOT NULL,
      conteudo TEXT NOT NULL, vigenteDesde DATETIME, publicado BOOLEAN NOT NULL DEFAULT 0,
      CHECK (publicado = 0 OR vigenteDesde IS NOT NULL), UNIQUE (tipo, versao)
    )`);
    await runner.query(`CREATE TRIGGER documentos_legais_preservar_edicao BEFORE UPDATE ON documentos_legais
      WHEN OLD.publicado = 1 BEGIN SELECT RAISE(ABORT, 'Versão publicada é imutável'); END`);
    await runner.query(`CREATE TRIGGER documentos_legais_preservar_exclusao BEFORE DELETE ON documentos_legais
      WHEN OLD.publicado = 1 BEGIN SELECT RAISE(ABORT, 'Versão publicada é imutável'); END`);
    await runner.query(`CREATE TABLE aceites_documentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT, usuarioId INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      documentoId INTEGER NOT NULL REFERENCES documentos_legais(id) ON DELETE RESTRICT,
      acao VARCHAR NOT NULL CHECK (acao IN ('ACEITE', 'CIENCIA')),
      origem VARCHAR NOT NULL CHECK (origem IN ('AUTOCADASTRO', 'CONVITE', 'CONTA')),
      registradoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE (usuarioId, documentoId)
    )`);
    await runner.query(
      'INSERT INTO documentos_legais (tipo, versao, conteudo) VALUES (?, ?, ?), (?, ?, ?)',
      [
        'TERMOS',
        '0.1-minuta',
        TERMOS_MINUTA,
        'PRIVACIDADE',
        '0.1-minuta',
        PRIVACIDADE_MINUTA,
      ],
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    for (const table of [
      'aceites_documentos',
      'documentos_legais',
      'convites_empresa',
      'usuarios_empresas',
      'empresas',
    ]) {
      await runner.query(`DROP TABLE ${table}`);
    }
    await runner.query('DROP INDEX users_email_normalizado');
    for (const column of [
      'detalheComoConheceu',
      'comoConheceu',
      'avisosWhatsapp',
      'endereco',
      'pendenteAtivacao',
    ]) {
      await runner.query(`ALTER TABLE users DROP COLUMN ${column}`);
    }
  }
}
