import { AccessCache, AccessRepository } from '../access.ports';
import { AssignmentRecord, UnitNode, UnitType } from '../access.types';

const unit = (
  id: string,
  type: UnitType,
  parentId: string | null,
): UnitNode => ({ id, type, parentId });

export const fixtureUnits = (): UnitNode[] => [
  unit('branch', 'BRANCH', null),
  unit('ras', 'SOCIETY', 'branch'),
  unit('pes', 'SOCIETY', 'branch'),
  unit('branch-it', 'COMMITTEE', 'branch'),
  unit('ras-it', 'COMMITTEE', 'ras'),
  unit('ras-branding', 'COMMITTEE', 'ras'),
  unit('pes-it', 'COMMITTEE', 'pes'),
  unit('pes-media', 'COMMITTEE', 'pes'),
  unit('pes-branding', 'COMMITTEE', 'pes'),
];

type StoredAssignment = AssignmentRecord & { userId: string; roleId: string };

export class FakeRepository implements AccessRepository {
  units = fixtureUnits();
  assignments: StoredAssignment[] = [];
  loads = 0;

  grant(userId: string, orgUnitId: string, extra: Partial<StoredAssignment> = {}) {
    const row: StoredAssignment = {
      id: `a${this.assignments.length + 1}`,
      userId,
      roleId: 'role-1',
      orgUnitId,
      inheritDown: false,
      startsAt: new Date('2026-01-01T00:00:00Z'),
      endsAt: null,
      permissions: ['workshop:update'],
      ...extra,
    };
    this.assignments.push(row);
    return row;
  }

  async loadAssignments(userId: string) {
    this.loads++;
    return structuredClone(this.assignments.filter((a) => a.userId === userId));
  }
  async loadUnits() {
    return structuredClone(this.units);
  }
  async findUserIdsByRole(roleId: string) {
    return this.assignments.filter((a) => a.roleId === roleId).map((a) => a.userId);
  }
  async findUserIdsInheritingFrom(unitIds: string[]) {
    return this.assignments
      .filter((a) => a.inheritDown && unitIds.includes(a.orgUnitId))
      .map((a) => a.userId);
  }
}

/** Ignores TTL on purpose: tests must pass through invalidation, not expiry. */
export class FakeCache implements AccessCache {
  store = new Map<string, string>();
  async get(key: string) {
    return this.store.get(key) ?? null;
  }
  async set(key: string, value: string) {
    this.store.set(key, value);
  }
  async setIfAbsent(key: string, value: string) {
    if (!this.store.has(key)) this.store.set(key, value);
  }
}
