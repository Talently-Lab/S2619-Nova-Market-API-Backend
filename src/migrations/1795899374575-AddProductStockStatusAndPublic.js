export class AddProductStockStatusAndPublic1795899374575 {
  name = 'AddProductStockStatusAndPublic1795899374575';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE products
        ADD COLUMN stock_status VARCHAR DEFAULT NULL,
        ADD COLUMN public BOOLEAN NOT NULL DEFAULT true;
    `);

    await queryRunner.query(`
      ALTER TABLE products
        ADD CONSTRAINT "CHK_products_stock_status"
        CHECK (stock_status IS NULL OR stock_status IN ('SIN STOCK', 'STOCK BAJO', 'NORMAL'));
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE products
        DROP CONSTRAINT "CHK_products_stock_status",
        DROP COLUMN public,
        DROP COLUMN stock_status;
    `);
  }
}
