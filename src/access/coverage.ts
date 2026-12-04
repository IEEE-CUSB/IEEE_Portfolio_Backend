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

/** Spec 4.2: the same unit, or a descendant of it when inherit_down is set. */
export function covers(a: AssignmentRecord, unit: UnitNode, units: UnitIndex): boolean {
  return (
    unit.id === a.orgUnitId ||
    (a.inheritDown && selfAndAncestorIds(unit.id, units).includes(a.orgUnitId))
  );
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
