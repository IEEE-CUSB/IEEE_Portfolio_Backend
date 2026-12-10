import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { AccessService } from '../../access/access.service';

export interface ScopeTarget {
  /** Alias of the table that owns the org-unit column (the root alias, or the joined parent's alias). */
  alias: string;

  /** Column holding the owning org-unit id, e.g. 'org_unit_id'. Must be a trusted constant, never user input. */
  column: string;

  /** For derived resources: JOIN to the parent that owns the unit, so scope is inherited, never duplicated. */
  join?: { entity: any; alias: string; on: string };
}
export type ScopeMode = 'read' | 'write';

let seq = 0;

/**
 * Narrows `qb` in SQL to rows the user may access.
 *  read  -> owner IN (accessible units ∪ their ancestors)   (read-up)
 *  write -> owner IN (accessible units)                     (ancestor-owned rows are NOT modifiable)
 * Empty scope -> `1 = 0` (fail closed). Uses andWhere, so it composes with existing filters.
 */
export async function applyScope<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  access: AccessService,
  userId: string,
  permission: string,
  target: ScopeTarget,
  mode: ScopeMode = 'read',
): Promise<SelectQueryBuilder<T>> {
  const ids =
    mode === 'read'
      ? await access.readableUnitIds(userId, permission)
      : await access.accessibleUnitIds(userId, permission);

  if (target.join)
    qb.innerJoin(target.join.entity, target.join.alias, target.join.on);

  // fail safe
  if (ids.length === 0) return qb.andWhere('1 = 0');

  // avoid collissions
  const p = `rbacScope${++seq}`;

  return qb.andWhere(`${target.alias}.${target.column} IN (:...${p})`, {
    [p]: ids,
  });
}
