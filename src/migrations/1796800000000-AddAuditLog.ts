import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SCRUM-105: audit_log, the record of every role grant, revoke and rejected
 * escalation attempt. No foreign keys on purpose: history must outlive the
 * users, roles, units and assignments it points at.
 */
export class AddAuditLog1796800000000 implements MigrationInterface {
  name = 'AddAuditLog1796800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "audit_log" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "action" character varying(40) NOT NULL,
        "actor_id" uuid,
        "target_user_id" uuid,
        "role_id" uuid,
        "org_unit_id" uuid,
        "assignment_id" uuid,
        "details" jsonb,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_audit_log_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_audit_log_action" CHECK ("action" IN ('GRANT', 'REVOKE', 'ESCALATION_DENIED'))
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_log_actor" ON "audit_log" ("actor_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_log_target_user" ON "audit_log" ("target_user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_log_created_at" ON "audit_log" ("created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "audit_log"`);
  }
}
