import { MigrationInterface, QueryRunner } from 'typeorm';

export class OrgUnitsSchemaFoundation1796000000000
  implements MigrationInterface
{
  name = 'OrgUnitsSchemaFoundation1796000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."org_unit_type_enum" AS ENUM ('branch', 'society', 'committee')
    `);

    await queryRunner.query(`
      CREATE TABLE "org_units" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" character varying(150) NOT NULL,
        "slug" character varying(100) NOT NULL,
        "type" "public"."org_unit_type_enum" NOT NULL,
        "parent_id" uuid,
        "depth" integer NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_org_units_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_org_units_slug" UNIQUE ("slug"),
        CONSTRAINT "CHK_org_units_depth" CHECK ("depth" BETWEEN 1 AND 3),
        CONSTRAINT "CHK_org_units_root_consistency" CHECK (
          ("parent_id" IS NULL AND "depth" = 1 AND "type" = 'branch')
          OR
          ("parent_id" IS NOT NULL AND "depth" > 1 AND "type" <> 'branch')
        ),
        CONSTRAINT "FK_org_units_parent" FOREIGN KEY ("parent_id")
          REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_org_units_single_root"
      ON "org_units" ("type")
      WHERE "parent_id" IS NULL
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION prevent_org_unit_parent_update()
      RETURNS TRIGGER AS $$
      BEGIN
        IF NEW.parent_id IS DISTINCT FROM OLD.parent_id THEN
          RAISE EXCEPTION 'parent_id is immutable and cannot be changed';
        END IF;
        IF NEW.depth IS DISTINCT FROM OLD.depth THEN
          RAISE EXCEPTION 'depth is immutable and cannot be changed';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await queryRunner.query(`
      CREATE TRIGGER "trg_prevent_org_unit_parent_update"
      BEFORE UPDATE ON "org_units"
      FOR EACH ROW
      EXECUTE FUNCTION prevent_org_unit_parent_update();
    `);

    await queryRunner.query(`
      CREATE TABLE "societies" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "org_unit_id" uuid NOT NULL,
        "code" character varying(30) NOT NULL,
        "description" text,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_societies_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_societies_org_unit_id" UNIQUE ("org_unit_id"),
        CONSTRAINT "UQ_societies_code" UNIQUE ("code"),
        CONSTRAINT "FK_societies_org_unit" FOREIGN KEY ("org_unit_id")
          REFERENCES "org_units"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "committees"
      ADD COLUMN "org_unit_id" uuid
    `);

    await queryRunner.query(`
      ALTER TABLE "committees"
      ADD CONSTRAINT "UQ_committees_org_unit_id" UNIQUE ("org_unit_id")
    `);

    await queryRunner.query(`
      ALTER TABLE "committees"
      ADD CONSTRAINT "FK_committees_org_unit" FOREIGN KEY ("org_unit_id")
        REFERENCES "org_units"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "committees" DROP CONSTRAINT "FK_committees_org_unit"
    `);
    await queryRunner.query(`
      ALTER TABLE "committees" DROP CONSTRAINT "UQ_committees_org_unit_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "committees" DROP COLUMN "org_unit_id"
    `);

    await queryRunner.query(`DROP TABLE "societies"`);

    await queryRunner.query(`
      DROP TRIGGER IF EXISTS "trg_prevent_org_unit_parent_update" ON "org_units"
    `);
    await queryRunner.query(`
      DROP FUNCTION IF EXISTS prevent_org_unit_parent_update()
    `);
    await queryRunner.query(`DROP INDEX "UQ_org_units_single_root"`);
    await queryRunner.query(`DROP TABLE "org_units"`);
    await queryRunner.query(`DROP TYPE "public"."org_unit_type_enum"`);
  }
}