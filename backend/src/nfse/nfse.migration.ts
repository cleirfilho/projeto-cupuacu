import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateNfse1796486700000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`CREATE TABLE nfse_config (
      empresa INTEGER PRIMARY KEY REFERENCES empresas(id),
      dados TEXT NOT NULL,
      versao INTEGER NOT NULL DEFAULT 1
    )`);
    await db.query(`CREATE TABLE nfse_certificados (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa INTEGER NOT NULL REFERENCES empresas(id),
      envelope TEXT NOT NULL,
      titular TEXT NOT NULL,
      validade TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      ativo INTEGER NOT NULL CHECK (ativo IN (0,1)),
      criado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await db.query(
      'CREATE UNIQUE INDEX nfse_certificado_ativo ON nfse_certificados(empresa) WHERE ativo=1',
    );
    await db.query(`CREATE TABLE nfse_documentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa INTEGER NOT NULL REFERENCES empresas(id),
      ator INTEGER NOT NULL REFERENCES users(id),
      ambiente TEXT NOT NULL CHECK (ambiente IN ('restrita','producao')),
      estado TEXT NOT NULL,
      operacao TEXT NOT NULL,
      dados TEXT NOT NULL,
      competencia TEXT NOT NULL,
      valorCentavos INTEGER NOT NULL,
      dpsId TEXT,
      dpsXml TEXT,
      chave TEXT,
      numero TEXT,
      autorizadoEm TEXT,
      nfseXml TEXT,
      substitui INTEGER REFERENCES nfse_documentos(id),
      erro TEXT,
      criado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(empresa,ambiente,operacao),
      UNIQUE(ambiente,dpsId),
      UNIQUE(ambiente,chave)
    )`);
    await db.query(
      'CREATE INDEX nfse_documentos_empresa ON nfse_documentos(empresa,ambiente,estado,id)',
    );
    await db.query(
      "CREATE UNIQUE INDEX nfse_substituicao_ativa ON nfse_documentos(substitui) WHERE substitui IS NOT NULL AND estado<>'REJEITADA'",
    );
    await db.query(`CREATE TABLE nfse_sequencias (
      empresa INTEGER NOT NULL REFERENCES empresas(id),
      ambiente TEXT NOT NULL,
      serie TEXT NOT NULL,
      ultimo INTEGER NOT NULL,
      PRIMARY KEY (empresa,ambiente,serie)
    )`);
    await db.query(`CREATE TABLE nfse_auditoria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa INTEGER NOT NULL REFERENCES empresas(id),
      ator INTEGER NOT NULL REFERENCES users(id),
      documento INTEGER REFERENCES nfse_documentos(id),
      operacao TEXT NOT NULL,
      resultado TEXT NOT NULL,
      codigoHttp INTEGER,
      duracaoMs INTEGER,
      xml TEXT,
      criado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await db.query(
      'CREATE INDEX nfse_auditoria_empresa ON nfse_auditoria(empresa,id)',
    );
    await db.query(`CREATE TABLE nfse_referencias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa INTEGER NOT NULL REFERENCES empresas(id),
      tipo TEXT NOT NULL CHECK (tipo IN ('tomadores','servicos')),
      nome TEXT NOT NULL,
      dados TEXT NOT NULL,
      UNIQUE(empresa,tipo,nome)
    )`);
    await db.query(`CREATE TABLE nfse_adn_cursor (
      empresa INTEGER NOT NULL REFERENCES empresas(id),
      ambiente TEXT NOT NULL CHECK (ambiente IN ('restrita','producao')),
      nsu INTEGER NOT NULL,
      PRIMARY KEY (empresa,ambiente)
    )`);
    await db.query(`CREATE TABLE nfse_adn_documentos (
      empresa INTEGER NOT NULL REFERENCES empresas(id),
      ambiente TEXT NOT NULL CHECK (ambiente IN ('restrita','producao')),
      nsu INTEGER NOT NULL,
      chave TEXT NOT NULL,
      tipo TEXT NOT NULL,
      xml TEXT NOT NULL,
      PRIMARY KEY (empresa,ambiente,nsu)
    )`);
    await db.query(`CREATE TABLE nfse_avisos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa INTEGER NOT NULL REFERENCES empresas(id),
      usuario INTEGER NOT NULL REFERENCES users(id),
      chave TEXT NOT NULL,
      mensagem TEXT NOT NULL,
      criado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(empresa,usuario,chave)
    )`);
    await db.query(
      'CREATE INDEX nfse_avisos_usuario ON nfse_avisos(empresa,usuario,id)',
    );
  }

  async down(db: QueryRunner) {
    for (const tabela of [
      'nfse_avisos',
      'nfse_adn_documentos',
      'nfse_adn_cursor',
      'nfse_referencias',
      'nfse_auditoria',
      'nfse_sequencias',
      'nfse_documentos',
      'nfse_certificados',
      'nfse_config',
    ]) {
      await db.query('DROP TABLE ' + tabela);
    }
  }
}
