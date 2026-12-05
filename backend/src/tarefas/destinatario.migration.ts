import { MigrationInterface, QueryRunner } from 'typeorm';

export class DestinatarioTarefa1796486500000 implements MigrationInterface {
  async up(r: QueryRunner) {
    await this.recriarItens(r, true);
  }

  async down(r: QueryRunner) {
    if (
      (
        await r.query(
          "SELECT 1 FROM tarefa_itens WHERE destinatario IS NOT NULL UNION ALL SELECT 1 FROM tarefa_modelos WHERE json_extract(config,'$.destinatario') IS NOT NULL LIMIT 1",
        )
      ).length
    )
      throw new Error(
        'Há tarefas ou modelos individuais que precisam ser preservados.',
      );
    await this.recriarItens(r, false);
  }

  private async recriarItens(r: QueryRunner, individual: boolean) {
    const colunas =
      'id,empresa,tipo,titulo,descricao,instrucoes,prazo,periodicidade,exigencia,status,categoria,responsavel,prioridade,modelo,periodo,avisos,criado,enviado';
    await r.query(`CREATE TABLE tarefa_itens_nova (
      id INTEGER PRIMARY KEY, empresa INTEGER ${individual ? '' : 'NOT NULL'} REFERENCES empresas(id), tipo TEXT NOT NULL,
      titulo TEXT NOT NULL, descricao TEXT NOT NULL, instrucoes TEXT NOT NULL DEFAULT '',
      prazo TEXT, periodicidade TEXT, exigencia TEXT, status TEXT NOT NULL, categoria TEXT,
      responsavel INTEGER REFERENCES users(id), prioridade TEXT NOT NULL DEFAULT 'Normal',
      modelo INTEGER REFERENCES tarefa_modelos(id), periodo TEXT, avisos TEXT NOT NULL,
      criado TEXT NOT NULL, enviado TEXT,
      ${individual ? "destinatario INTEGER REFERENCES users(id), CHECK ((empresa IS NULL) <> (destinatario IS NULL)), CHECK (destinatario IS NULL OR tipo='Tarefa'), UNIQUE(modelo,destinatario,periodo)," : ''}
      UNIQUE(modelo,empresa,periodo))`);
    await r.query(
      `INSERT INTO tarefa_itens_nova(${colunas}) SELECT ${colunas} FROM tarefa_itens`,
    );
    await r.query('DROP TABLE tarefa_itens');
    await r.query('ALTER TABLE tarefa_itens_nova RENAME TO tarefa_itens');
    await r.query(
      'CREATE INDEX tarefa_fila ON tarefa_itens(empresa,tipo,status,prazo)',
    );
    if (individual)
      await r.query(
        'CREATE INDEX tarefa_pessoal ON tarefa_itens(destinatario,status,prazo) WHERE destinatario IS NOT NULL',
      );
  }
}
