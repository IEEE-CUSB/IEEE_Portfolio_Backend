import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMemberships1798502400000 implements MigrationInterface {
  name = 'AddMemberships1798502400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "membership_status_enum" AS ENUM ('ACTIVE', 'ENDED')`,
    );

    await queryRunner.query(`
      CREATE TABLE "memberships" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid,
        "org_unit_id" uuid NOT NULL,
        "position" character varying(100) NOT NULL,
        "status" "membership_status_enum" NOT NULL DEFAULT 'ACTIVE',
        "starts_at" TIMESTAMP WITH TIME ZONE,
        "ends_at" TIMESTAMP WITH TIME ZONE,
        "name" character varying(255) NOT NULL,
        "email" character varying(255),
        "image_url" character varying,
        "image_public_id" character varying,
        "bio" text,
        "linkedin" character varying,
        "github" character varying,
        "twitter" character varying,
        "display_order" integer,
        "source_table" character varying(50),
        "source_id" uuid,
        "created_by" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_25d28bd932097a9e90495ede7b4" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_memberships_term" CHECK ("ends_at" >= "starts_at"),
        CONSTRAINT "FK_7c1e2fdfed4f6838e0c05ae5051" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_bc86f2092c5deffa72b222bc501" FOREIGN KEY ("org_unit_id")
          REFERENCES "org_units"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_9ec9ddcfb72aca9ffd7544be68d" FOREIGN KEY ("created_by")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "IDX_memberships_user_org" ON "memberships" ("user_id", "org_unit_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_memberships_org_unit" ON "memberships" ("org_unit_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_memberships_source" ON "memberships" ("source_table", "source_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "memberships"`);
    await queryRunner.query(`DROP TYPE "membership_status_enum"`);
  }
}
