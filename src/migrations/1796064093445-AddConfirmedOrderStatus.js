export class AddConfirmedOrderStatus1796064093445 {
  name = 'AddConfirmedOrderStatus1796064093445';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE orders
        DROP CONSTRAINT "CHK_orders_status",
        ADD CONSTRAINT "CHK_orders_status"
          CHECK (status IN ('pending', 'confirmed', 'paid', 'shipped', 'delivered', 'cancelled'));
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE orders
        DROP CONSTRAINT "CHK_orders_status",
        ADD CONSTRAINT "CHK_orders_status"
          CHECK (status IN ('pending', 'paid', 'shipped', 'delivered', 'cancelled'));
    `);
  }
}
