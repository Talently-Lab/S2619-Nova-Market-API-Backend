export class AddOrderShippingAddress1796058122870 {
  name = 'AddOrderShippingAddress1796058122870';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE orders
        ADD COLUMN client_full_name VARCHAR NULL,
        ADD COLUMN city VARCHAR NULL,
        ADD COLUMN street VARCHAR NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE orders
        DROP COLUMN street,
        DROP COLUMN city,
        DROP COLUMN client_full_name;
    `);
  }
}
