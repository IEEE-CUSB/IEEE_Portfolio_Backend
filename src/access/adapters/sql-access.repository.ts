import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AccessRepository } from '../access.ports';
import { AssignmentRecord, UnitNode } from '../access.types';

/**
 * Raw SQL, so this does not depend on the S1-1 / S1-6 entity classes.
 * Check table and column names against those migrations.
 */
@Injectable()
export class SqlAccessRepository implements AccessRepository {
  constructor(private readonly db: DataSource) {}

  loadAssignments(userId: string): Promise<AssignmentRecord[]> {
    return this.db.query(
      `SELECT ra.id,
              ra.org_unit_id AS "orgUnitId",
              ra.inherit_down AS "inheritDown",
              ra.starts_at AS "startsAt",
              ra.ends_at AS "endsAt",
              COALESCE(array_agg(p.key::text) FILTER (WHERE p.key IS NOT NULL),
                       ARRAY[]::text[]) AS permissions
         FROM role_assignments ra
         LEFT JOIN role_permissions rp ON rp.role_id = ra.role_id
         LEFT JOIN permissions p ON p.id = rp.permission_id
        WHERE ra.user_id = $1
        GROUP BY ra.id`,
      [userId],
    );
  }

  loadUnits(): Promise<UnitNode[]> {
    return this.db.query(
      `SELECT id, type, parent_id AS "parentId", name FROM org_units`,
    );
  }

  findUserIdsByRole(roleId: string): Promise<string[]> {
    return this.userIds('role_id = $1', roleId);
  }

  findUserIdsInheritingFrom(unitIds: string[]): Promise<string[]> {
    return this.userIds('inherit_down AND org_unit_id = ANY($1)', unitIds);
  }

  /** `where` is always a constant from this file; values are parameters. */
  private async userIds(where: string, param: string | string[]): Promise<string[]> {
    const rows: { userId: string | number }[] = await this.db.query(
      `SELECT DISTINCT user_id AS "userId" FROM role_assignments WHERE ${where}`,
      [param],
    );
    return rows.map((r) => String(r.userId));
  }
}
