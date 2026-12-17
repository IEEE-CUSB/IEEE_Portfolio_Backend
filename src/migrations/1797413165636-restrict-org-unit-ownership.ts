import { MigrationInterface, QueryRunner } from 'typeorm';

const OWNED_TABLES = ['events', 'workshops', 'vacancies', 'awards'] as const;
export class RestrictOrgUnitOwnership1797413165636 implements MigrationInterface {
  name = 'RestrictOrgUnitOwnership1797413165636';

  async up(q: QueryRunner) {
    for (const t of OWNED_TABLES) await this.replaceFk(q, t, 'RESTRICT');
    await q.query(`ALTER TABLE "instructors" DROP COLUMN "org_unit_id"`);
  }

  async down(q: QueryRunner) {
    await q.query(`ALTER TABLE "instructors" ADD COLUMN "org_unit_id" uuid`);
    await q.query(`ALTER TABLE "instructors" ADD CONSTRAINT "FK_instructors_org_unit"
      FOREIGN KEY ("org_unit_id") REFERENCES "org_units"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
    await q.query(
      `CREATE INDEX "IDX_instructors_org_unit_id" ON "instructors" ("org_unit_id")`,
    );
    for (const t of OWNED_TABLES) await this.replaceFk(q, t, 'SET NULL');
  }

  private async replaceFk(
    q: QueryRunner,
    table: string,
    onDelete: 'RESTRICT' | 'SET NULL',
  ) {
    await q.query(
      `ALTER TABLE "${table}" DROP CONSTRAINT "FK_${table}_org_unit"`,
    );
    await q.query(`ALTER TABLE "${table}" ADD CONSTRAINT "FK_${table}_org_unit"
      FOREIGN KEY ("org_unit_id") REFERENCES "org_units"("id") ON DELETE ${onDelete} ON UPDATE CASCADE`);
  }
}
