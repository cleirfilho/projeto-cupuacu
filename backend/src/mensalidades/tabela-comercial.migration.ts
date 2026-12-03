import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTabelaComercial1796299200000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE tabela_comercial (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        valores TEXT NOT NULL
      )
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE tabela_comercial');
  }
}
