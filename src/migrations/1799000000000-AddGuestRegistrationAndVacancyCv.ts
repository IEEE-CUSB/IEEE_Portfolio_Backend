import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds optional guest (non-registered) registration support across events,
 * workshops, and vacancies, plus per-vacancy `requires_cv` control.
 */
export class AddGuestRegistrationAndVacancyCv1799000000000
  implements MigrationInterface
{
  name = 'AddGuestRegistrationAndVacancyCv1799000000000';

  public async up(q: QueryRunner): Promise<void> {
    // Per-item switches
    await q.query(
      `ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "allow_guest_registration" boolean NOT NULL DEFAULT false`,
    );
    await q.query(
      `ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "allow_guest_registration" boolean NOT NULL DEFAULT false`,
    );
    await q.query(
      `ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "allow_guest_registration" boolean NOT NULL DEFAULT false`,
    );
    await q.query(
      `ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "requires_cv" boolean NOT NULL DEFAULT true`,
    );

    // Allow nullable user_id and store structured guest/applicant info on registrations & applications
    for (const table of [
      'event_registrations',
      'workshop_registrations',
      'applications',
    ]) {
      await q.query(
        `ALTER TABLE "${table}" ALTER COLUMN "user_id" DROP NOT NULL`,
      );
      await q.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "guest_name" character varying`,
      );
      await q.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "guest_email" character varying`,
      );
      await q.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "guest_phone" character varying`,
      );
      await q.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "guest_university" character varying`,
      );
      await q.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "guest_faculty" character varying`,
      );
      await q.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "guest_academic_year" integer`,
      );
      await q.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "guest_major" character varying`,
      );
      await q.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "guest_cv_file_key" character varying`,
      );
    }

    // Prevent duplicate active guest registrations per item by email (case-insensitive)
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_event_registration_guest_email" ON "event_registrations" ("event_id", LOWER("guest_email")) WHERE "user_id" IS NULL AND "guest_email" IS NOT NULL AND "status" <> 'cancelled'`,
    );
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_workshop_registration_guest_email" ON "workshop_registrations" ("workshop_id", LOWER("guest_email")) WHERE "user_id" IS NULL AND "guest_email" IS NOT NULL AND "status" <> 'cancelled'`,
    );
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_application_guest_email" ON "applications" ("vacancy_id", LOWER("guest_email")) WHERE "user_id" IS NULL AND "guest_email" IS NOT NULL`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS "UQ_application_guest_email"`);
    await q.query(
      `DROP INDEX IF EXISTS "UQ_workshop_registration_guest_email"`,
    );
    await q.query(`DROP INDEX IF EXISTS "UQ_event_registration_guest_email"`);

    for (const table of [
      'applications',
      'workshop_registrations',
      'event_registrations',
    ]) {
      await q.query(
        `ALTER TABLE "${table}" DROP COLUMN IF EXISTS "guest_cv_file_key"`,
      );
      await q.query(
        `ALTER TABLE "${table}" DROP COLUMN IF EXISTS "guest_major"`,
      );
      await q.query(
        `ALTER TABLE "${table}" DROP COLUMN IF EXISTS "guest_academic_year"`,
      );
      await q.query(
        `ALTER TABLE "${table}" DROP COLUMN IF EXISTS "guest_faculty"`,
      );
      await q.query(
        `ALTER TABLE "${table}" DROP COLUMN IF EXISTS "guest_university"`,
      );
      await q.query(
        `ALTER TABLE "${table}" DROP COLUMN IF EXISTS "guest_phone"`,
      );
      await q.query(
        `ALTER TABLE "${table}" DROP COLUMN IF EXISTS "guest_email"`,
      );
      await q.query(
        `ALTER TABLE "${table}" DROP COLUMN IF EXISTS "guest_name"`,
      );
    }

    await q.query(
      `ALTER TABLE "vacancies" DROP COLUMN IF EXISTS "requires_cv"`,
    );
    await q.query(
      `ALTER TABLE "vacancies" DROP COLUMN IF EXISTS "allow_guest_registration"`,
    );
    await q.query(
      `ALTER TABLE "workshops" DROP COLUMN IF EXISTS "allow_guest_registration"`,
    );
    await q.query(
      `ALTER TABLE "events" DROP COLUMN IF EXISTS "allow_guest_registration"`,
    );
  }
}
