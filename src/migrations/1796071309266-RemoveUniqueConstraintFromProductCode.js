export class RemoveUniqueConstraintFromProductCode1796071309266 {
  name = 'RemoveUniqueConstraintFromProductCode1796071309266';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE products
        DROP CONSTRAINT IF EXISTS "UQ_products_code";
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE products
        ADD CONSTRAINT "UQ_products_code" UNIQUE (code);
    `);
  }
}
