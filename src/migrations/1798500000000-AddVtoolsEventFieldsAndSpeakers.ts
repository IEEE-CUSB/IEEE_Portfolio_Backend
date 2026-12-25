import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddVtoolsEventFieldsAndSpeakers1798500000000
  implements MigrationInterface
{
  name = 'AddVtoolsEventFieldsAndSpeakers1798500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."events_location_type_enum" AS ENUM('physical', 'virtual', 'hybrid');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "events"
        ADD COLUMN IF NOT EXISTS "vtools_id" integer,
        ADD COLUMN IF NOT EXISTS "vtools_url" character varying,
        ADD COLUMN IF NOT EXISTS "location_type" "public"."events_location_type_enum" NOT NULL DEFAULT 'physical',
        ADD COLUMN IF NOT EXISTS "map_url" character varying,
        ADD COLUMN IF NOT EXISTS "attendees_count" integer,
        ADD COLUMN IF NOT EXISTS "ieee_members_count" integer,
        ADD COLUMN IF NOT EXISTS "sub_category" character varying,
        ADD COLUMN IF NOT EXISTS "cosponsors" text[],
        ADD COLUMN IF NOT EXISTS "tags" text[] NOT NULL DEFAULT '{}',
        ADD COLUMN IF NOT EXISTS "hosts" text[]
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "events"
          ADD CONSTRAINT "UQ_events_vtools_id" UNIQUE ("vtools_id");
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "events_images"
        ADD COLUMN IF NOT EXISTS "caption" character varying
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "event_speakers" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "event_id" uuid NOT NULL,
        "name" character varying(200) NOT NULL,
        "affiliation" character varying(255),
        "topic" character varying(255),
        "topic_description" text,
        "bio" text,
        "profile_url" character varying,
        "image_url" character varying,
        "image_public_id" character varying,
        "sort_order" integer NOT NULL DEFAULT 0,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_event_speakers_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_event_speakers_event_id" FOREIGN KEY ("event_id")
          REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_event_speakers_event_id"
      ON "event_speakers" ("event_id")
    `);

    // Seed additional IEEE vTools event categories idempotently
    await queryRunner.query(`
      INSERT INTO "categories" ("name", "type")
      VALUES
        ('Professional', 'EVENT'),
        ('Administrative', 'EVENT')
      ON CONFLICT ("name", "type") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_event_speakers_event_id"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "event_speakers"`);

    await queryRunner.query(
      `ALTER TABLE "events_images" DROP COLUMN IF EXISTS "caption"`,
    );

    await queryRunner.query(
      `ALTER TABLE "events" DROP CONSTRAINT IF EXISTS "UQ_events_vtools_id"`,
    );
    await queryRunner.query(`
      ALTER TABLE "events"
        DROP COLUMN IF EXISTS "hosts",
        DROP COLUMN IF EXISTS "tags",
        DROP COLUMN IF EXISTS "cosponsors",
        DROP COLUMN IF EXISTS "sub_category",
        DROP COLUMN IF EXISTS "ieee_members_count",
        DROP COLUMN IF EXISTS "attendees_count",
        DROP COLUMN IF EXISTS "map_url",
        DROP COLUMN IF EXISTS "location_type",
        DROP COLUMN IF EXISTS "vtools_url",
        DROP COLUMN IF EXISTS "vtools_id"
    `);

    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."events_location_type_enum"`,
    );
  }
}
