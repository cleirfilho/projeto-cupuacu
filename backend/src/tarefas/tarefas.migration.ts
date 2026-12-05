import { MigrationInterface, QueryRunner } from 'typeorm';

export class TarefasContabeis1796486400000 implements MigrationInterface {
  async up(r: QueryRunner) {
    await r.query(`CREATE TABLE tarefa_modelos (
      id INTEGER PRIMARY KEY, config TEXT NOT NULL, estado TEXT NOT NULL, cursor TEXT NOT NULL,
      autor INTEGER NOT NULL REFERENCES users(id))`);
    await r.query(`CREATE TABLE tarefa_itens (
      id INTEGER PRIMARY KEY, empresa INTEGER NOT NULL REFERENCES empresas(id), tipo TEXT NOT NULL,
      titulo TEXT NOT NULL, descricao TEXT NOT NULL, instrucoes TEXT NOT NULL DEFAULT '',
      prazo TEXT, periodicidade TEXT, exigencia TEXT, status TEXT NOT NULL, categoria TEXT,
      responsavel INTEGER REFERENCES users(id), prioridade TEXT NOT NULL DEFAULT 'Normal',
      modelo INTEGER REFERENCES tarefa_modelos(id), periodo TEXT, avisos TEXT NOT NULL,
      criado TEXT NOT NULL, enviado TEXT, UNIQUE(modelo,empresa,periodo))`);
    await r.query(
      'CREATE INDEX tarefa_fila ON tarefa_itens(empresa,tipo,status,prazo)',
    );
    await r.query(`CREATE TABLE tarefa_eventos (id INTEGER PRIMARY KEY, item INTEGER NOT NULL REFERENCES tarefa_itens(id),
      autor INTEGER REFERENCES users(id), acao TEXT NOT NULL, texto TEXT NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL)`);
    await r.query(`CREATE TABLE tarefa_anexos (id INTEGER PRIMARY KEY, evento INTEGER REFERENCES tarefa_eventos(id),
      modelo INTEGER REFERENCES tarefa_modelos(id), nome TEXT NOT NULL, mime TEXT NOT NULL, dados BLOB NOT NULL,
      CHECK ((evento IS NULL) <> (modelo IS NULL)))`);
    await r.query('CREATE INDEX tarefa_historico ON tarefa_eventos(item,acao)');
    await r.query(`CREATE TABLE tarefa_avisos (id INTEGER PRIMARY KEY, item INTEGER NOT NULL REFERENCES tarefa_itens(id),
      usuario INTEGER NOT NULL REFERENCES users(id), chave TEXT NOT NULL, mensagem TEXT NOT NULL,
      canal TEXT NOT NULL, momento TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'agendada',
      tentativas INTEGER NOT NULL DEFAULT 0, retomar INTEGER NOT NULL DEFAULT 0, lida INTEGER NOT NULL DEFAULT 0,
      token TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(24)))),
      lembrete INTEGER NOT NULL DEFAULT 0, UNIQUE(item,usuario,chave,canal))`);
    await r.query(
      'CREATE INDEX tarefa_envio ON tarefa_avisos(estado,momento,retomar)',
    );
    await r.query(
      `CREATE TABLE tarefa_dispositivos (endpoint TEXT PRIMARY KEY, usuario INTEGER NOT NULL REFERENCES users(id), inscricao TEXT NOT NULL)`,
    );
    await r.query(`CREATE TABLE tarefa_push_entregues (aviso INTEGER NOT NULL REFERENCES tarefa_avisos(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL REFERENCES tarefa_dispositivos(endpoint) ON DELETE CASCADE, PRIMARY KEY(aviso,endpoint))`);
  }
  async down(r: QueryRunner) {
    for (const tabela of [
      'push_entregues',
      'dispositivos',
      'avisos',
      'anexos',
      'eventos',
      'itens',
      'modelos',
    ])
      await r.query('DROP TABLE tarefa_' + tabela);
  }
}
