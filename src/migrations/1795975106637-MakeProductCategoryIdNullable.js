export class MakeProductCategoryIdNullable1795975106637 {
  name = 'MakeProductCategoryIdNullable1795975106637';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE products
        ALTER COLUMN category_id DROP NOT NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE products
        ALTER COLUMN category_id SET NOT NULL;
    `);
  }
}
