import { OrgUnitType } from 'src/org-units/entities/org-unit.entity';
import { AssignmentRecord, ResolvedGrant, UnitNode } from './access.types';

export type UnitIndex = ReadonlyMap<string, UnitNode>;

export const indexUnits = (units: UnitNode[]): UnitIndex =>
  new Map(units.map((u) => [u.id, u]));

/** The unit itself, then its parent, up to the root. Safe against bad cyclic data. */
export function selfAndAncestorIds(unitId: string, units: UnitIndex): string[] {
  const chain: string[] = [];
  let current = units.get(unitId);
  while (current && !chain.includes(current.id)) {
    chain.push(current.id);
    current = current.parentId ? units.get(current.parentId) : undefined;
  }
  return chain;
}

// separates the societies from the branch, except for the super admin
function canInheritFromParent(parent: UnitNode, child: UnitNode): boolean {
  // Branch-level assignments must not inherit into societies.

  if (
    parent.type === OrgUnitType.BRANCH &&
    child.type === OrgUnitType.SOCIETY
  ) {
    return false;
  }

  return true;
}

/** Spec 4.2: the same unit, or a descendant of it when inherit_down is set. */
export function covers(
  a: AssignmentRecord,
  unit: UnitNode,
  units: UnitIndex,
): boolean {
  if (unit.id === a.orgUnitId) {
    return true;
  }

  if (!a.inheritDown) {
    return false;
  }

  let current = unit;

  while (current.parentId) {
    const parent = units.get(current.parentId);

    if (!parent || !canInheritFromParent(parent, current)) {
      return false;
    }

    if (parent.id === a.orgUnitId) {
      return true;
    }

    current = parent;
  }

  return false;
}

export function resolveGrants(
  assignments: AssignmentRecord[],
  units: UnitNode[],
): ResolvedGrant[] {
  const index = indexUnits(units);
  return assignments.map((a) => ({
    permissions: a.permissions,
    unitIds: units.filter((u) => covers(a, u, index)).map((u) => u.id),
    startsAt: a.startsAt.getTime(),
    endsAt: a.endsAt ? a.endsAt.getTime() : null,
  }));
}

/** Spec 4.2: starts_at <= now AND (ends_at is null OR ends_at > now). */
export const isActive = (g: ResolvedGrant, now: number): boolean =>
  g.startsAt <= now && (g.endsAt === null || g.endsAt > now);
