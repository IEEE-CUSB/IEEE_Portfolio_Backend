import { MigrationInterface, QueryRunner } from 'typeorm';

export class CommitteeInstructorPermissions1797413528197 implements MigrationInterface {
  name = 'CommitteeInstructorPermissions1797413528197';
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT r.id, p.id
    FROM roles r
    JOIN permissions p ON p.key = ANY($1::text[])
    WHERE r.name = 'Assigned Instructor'
    ON CONFLICT DO NOTHING
    `,
      [['workshop:create', 'workshop:update']],
    );

    await queryRunner.query(
      `
    UPDATE roles
    SET description = 'Workshops and sessions of their committee'
    WHERE name = 'Assigned Instructor'
    `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `
            DELETE FROM role_permissions
            WHERE role_id IN (
                SELECT id FROM roles
                WHERE name = 'Assigned Instructor'
            )
            AND permission_id IN (
                SELECT id FROM permissions
                WHERE key = ANY($1::text[])
            )
            `,
      [['workshop:create', 'workshop:update']],
    );
  }
}
