export class MakeUserLastNameNullable1796072160658 {
  name = 'MakeUserLastNameNullable1796072160658';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE users
        ALTER COLUMN "Last_Name" DROP NOT NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE users
        ALTER COLUMN "Last_Name" SET NOT NULL;
    `);
  }
}
