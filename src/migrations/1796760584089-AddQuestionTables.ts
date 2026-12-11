import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddQuestionTables1796760584089 implements MigrationInterface {
  name = 'AddQuestionTables1796760584089';

  public async up(q: QueryRunner): Promise<void> {
    for (const t of ['event', 'workshop']) {
      await q.query(
        `CREATE TYPE "public"."${t}_questions_type_enum" AS ENUM('TEXT','LONG_TEXT','MULTIPLE_CHOICE','FILE')`,
      );
      await q.query(`CREATE TABLE "${t}_questions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "${t}_id" uuid NOT NULL,
        "question_text" text NOT NULL,
        "type" "public"."${t}_questions_type_enum" NOT NULL,
        "options" text array,
        "is_required" boolean NOT NULL DEFAULT true,
        "order" integer NOT NULL DEFAULT 0,
        "allow_multiple_selection" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_${t}_questions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_${t}_questions_${t}" FOREIGN KEY ("${t}_id")
          REFERENCES "${t}s"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )`);
      await q.query(
        `CREATE INDEX "IDX_${t}_questions_${t}" ON "${t}_questions" ("${t}_id")`,
      );
    }
    await q.query(
      `ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "requires_approval" boolean NOT NULL DEFAULT false`,
    );
    await q.query(
      `ALTER TABLE "event_registrations" ADD COLUMN IF NOT EXISTS "answers" jsonb`,
    );
    await q.query(
      `ALTER TABLE "workshop_registrations" ADD COLUMN IF NOT EXISTS "answers" jsonb`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "workshop_registrations" DROP COLUMN "answers"`);
    await q.query(`ALTER TABLE "event_registrations" DROP COLUMN "answers"`);
    await q.query(`ALTER TABLE "events" DROP COLUMN "requires_approval"`);
    for (const t of ['workshop', 'event']) {
      await q.query(`DROP TABLE "${t}_questions"`);
      await q.query(`DROP TYPE "public"."${t}_questions_type_enum"`);
    }
  }
}
