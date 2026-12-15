import { MigrationInterface, QueryRunner } from 'typeorm';

export class UnifyEventRegistrationStatus1796694663932 implements MigrationInterface {
  name = 'UnifyEventRegistrationStatus1796694663932';

  public async up(q: QueryRunner): Promise<void> {
    // The column default references the old type, so drop it first.
    await q.query(
      `ALTER TABLE "event_registrations" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await q.query(
      `ALTER TYPE "public"."event_registrations_status_enum" RENAME TO "event_registrations_status_enum_old"`,
    );
    await q.query(
      `CREATE TYPE "public"."event_registrations_status_enum" AS ENUM('pending','accepted','rejected','cancelled','attended')`,
    );
    await q.query(`ALTER TABLE "event_registrations" ALTER COLUMN "status" TYPE "public"."event_registrations_status_enum"
      USING (CASE "status"::text
               WHEN 'registered' THEN 'accepted'
               WHEN 'waitlisted' THEN 'pending'
               ELSE "status"::text
             END)::"public"."event_registrations_status_enum"`);
    await q.query(
      `ALTER TABLE "event_registrations" ALTER COLUMN "status" SET DEFAULT 'pending'`,
    );
    await q.query(`DROP TYPE "public"."event_registrations_status_enum_old"`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "event_registrations" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await q.query(
      `ALTER TYPE "public"."event_registrations_status_enum" RENAME TO "event_registrations_status_enum_old"`,
    );
    await q.query(
      `CREATE TYPE "public"."event_registrations_status_enum" AS ENUM('registered','cancelled','attended','waitlisted')`,
    );
    await q.query(`ALTER TABLE "event_registrations" ALTER COLUMN "status" TYPE "public"."event_registrations_status_enum"
      USING (CASE "status"::text
               WHEN 'accepted' THEN 'registered'
               WHEN 'pending' THEN 'waitlisted'
               WHEN 'rejected' THEN 'cancelled'
               ELSE "status"::text
             END)::"public"."event_registrations_status_enum"`);
    await q.query(
      `ALTER TABLE "event_registrations" ALTER COLUMN "status" SET DEFAULT 'registered'`,
    );
    await q.query(`DROP TYPE "public"."event_registrations_status_enum_old"`);
  }
}
