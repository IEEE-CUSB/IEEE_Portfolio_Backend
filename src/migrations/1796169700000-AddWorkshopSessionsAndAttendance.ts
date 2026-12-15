import { MigrationInterface, QueryRunner } from 'typeorm';

/** Workshop sessions (one workshop -> many sessions) and per-session attendance. */
export class AddWorkshopSessionsAndAttendance1796169700000 implements MigrationInterface {
  name = 'AddWorkshopSessionsAndAttendance1796169700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. workshop_sessions
    await queryRunner.query(
      `CREATE TYPE "public"."workshop_sessions_status_enum" AS ENUM('SCHEDULED', 'OPEN', 'CLOSED', 'CANCELLED')`,
    );
    await queryRunner.query(`
      CREATE TABLE "workshop_sessions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "workshop_id" uuid NOT NULL,
        "title" character varying NOT NULL,
        "description" text,
        "location" character varying,
        "starts_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "ends_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "status" "public"."workshop_sessions_status_enum" NOT NULL DEFAULT 'SCHEDULED',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_workshop_sessions_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_workshop_sessions_time_range" CHECK ("ends_at" > "starts_at"),
        CONSTRAINT "FK_workshop_sessions_workshop" FOREIGN KEY ("workshop_id")
          REFERENCES "workshops"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )`);
    // Sessions are listed per workshop in time order.
    await queryRunner.query(
      `CREATE INDEX "IDX_workshop_sessions_workshop_starts" ON "workshop_sessions" ("workshop_id", "starts_at")`,
    );

    // 2. session_attendance
    await queryRunner.query(
      `CREATE TYPE "public"."session_attendance_status_enum" AS ENUM('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')`,
    );
    await queryRunner.query(`
      CREATE TABLE "session_attendance" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "session_id" uuid NOT NULL,
        "registration_id" uuid NOT NULL,
        "status" "public"."session_attendance_status_enum" NOT NULL DEFAULT 'PRESENT',
        "checked_in_at" TIMESTAMP WITH TIME ZONE,
        "marked_by" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_session_attendance_id" PRIMARY KEY ("id"),
        -- one attendance row per participant per session
        CONSTRAINT "UQ_session_attendance_session_registration" UNIQUE ("session_id", "registration_id"),
        CONSTRAINT "FK_session_attendance_session" FOREIGN KEY ("session_id")
          REFERENCES "workshop_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "FK_session_attendance_registration" FOREIGN KEY ("registration_id")
          REFERENCES "workshop_registrations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "FK_session_attendance_marked_by" FOREIGN KEY ("marked_by")
          REFERENCES "users"("id") ON DELETE SET NULL
      )`);
    // The unique (session_id, registration_id) already indexes lookups by session.
    await queryRunner.query(
      `CREATE INDEX "IDX_session_attendance_registration" ON "session_attendance" ("registration_id")`,
    );

    // 3. The registration must belong to the same workshop as the session.
    //    Needs two other tables, so a trigger enforces it (a CHECK cannot).
    await queryRunner.query(`
      CREATE FUNCTION "session_attendance_check_workshop"() RETURNS trigger AS $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM "workshop_sessions" s
          JOIN "workshop_registrations" r ON r."workshop_id" = s."workshop_id"
          WHERE s."id" = NEW.session_id AND r."id" = NEW.registration_id
        ) THEN
          RAISE EXCEPTION 'Registration % does not belong to the workshop of session %',
            NEW.registration_id, NEW.session_id
            USING ERRCODE = 'check_violation';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`);
    await queryRunner.query(`
      CREATE TRIGGER "trg_session_attendance_check_workshop"
      BEFORE INSERT OR UPDATE OF "session_id", "registration_id" ON "session_attendance"
      FOR EACH ROW EXECUTE FUNCTION "session_attendance_check_workshop"()`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_session_attendance_check_workshop" ON "session_attendance"`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS "session_attendance_check_workshop"()`,
    );
    await queryRunner.query(`DROP TABLE "session_attendance"`);
    await queryRunner.query(
      `DROP TYPE "public"."session_attendance_status_enum"`,
    );
    await queryRunner.query(`DROP TABLE "workshop_sessions"`);
    await queryRunner.query(
      `DROP TYPE "public"."workshop_sessions_status_enum"`,
    );
  }
}
