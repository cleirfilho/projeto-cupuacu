import { MigrationInterface, QueryRunner } from 'typeorm';

export class SenhaConvite1796486900000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE users ADD COLUMN senhaDefinidaNoConvite BOOLEAN NOT NULL DEFAULT 0',
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE users DROP COLUMN senhaDefinidaNoConvite');
  }
}
