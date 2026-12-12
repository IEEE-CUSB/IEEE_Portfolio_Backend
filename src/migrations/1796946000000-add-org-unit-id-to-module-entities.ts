import { MigrationInterface, QueryRunner } from 'typeorm';

const TABLES = [
  'events',
  'workshops',
  'vacancies',
  'awards',
  'instructors',
] as const;

export class AddOrgUnitIdToModuleEntities1796946000000 implements MigrationInterface {
  name = 'AddOrgUnitIdToModuleEntities1796946000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD COLUMN "org_unit_id" uuid`,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD CONSTRAINT "FK_${table}_org_unit" FOREIGN KEY ("org_unit_id") REFERENCES "org_units"("id") ON DELETE SET NULL ON UPDATE CASCADE`,
      );
      await queryRunner.query(
        `CREATE INDEX "IDX_${table}_org_unit_id" ON "${table}" ("org_unit_id")`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [...TABLES].reverse()) {
      await queryRunner.query(
        `ALTER TABLE "${table}" DROP CONSTRAINT "FK_${table}_org_unit"`,
      );
      await queryRunner.query(`DROP INDEX "IDX_${table}_org_unit_id"`);
      await queryRunner.query(
        `ALTER TABLE "${table}" DROP COLUMN "org_unit_id"`,
      );
    }
  }
}
