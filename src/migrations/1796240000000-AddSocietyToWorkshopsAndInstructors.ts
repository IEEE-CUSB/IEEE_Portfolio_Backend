import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSocietyToWorkshopsAndInstructors1796240000000 implements MigrationInterface {
  name = 'AddSocietyToWorkshopsAndInstructors1796240000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."instructors_society_enum" AS ENUM('EMBS', 'PES', 'RAS', 'CS', 'MAIN')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."workshops_society_enum" AS ENUM('EMBS', 'PES', 'RAS', 'CS', 'MAIN')`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructors" ADD "society" "public"."instructors_society_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workshops" ADD "society" "public"."workshops_society_enum"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "workshops" DROP COLUMN "society"`);
    await queryRunner.query(`ALTER TABLE "instructors" DROP COLUMN "society"`);
    await queryRunner.query(`DROP TYPE "public"."workshops_society_enum"`);
    await queryRunner.query(`DROP TYPE "public"."instructors_society_enum"`);
  }
}
