import { MigrationInterface, QueryRunner } from 'typeorm';

const previousHeading = [
  'Novidades e Conteúdos',
  'Acompanhe nossas novidades, informações e conteúdos especiais.',
];
const revisedHeading = [
  'Blog de contabilidade',
  'Artigos para empresas e profissionais liberais sobre impostos, folha de pagamento e obrigações contábeis.',
];

const updateHeading = `
  UPDATE blog_settings
  SET title = ?, description = ?
  WHERE id = 1 AND title = ? AND description = ?
`;

export class UpdateBlogHeading1796479200000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(updateHeading, [...revisedHeading, ...previousHeading]);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(updateHeading, [...previousHeading, ...revisedHeading]);
  }
}
