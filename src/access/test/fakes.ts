import { AccessCache, AccessRepository } from '../access.ports';
import { AssignmentRecord, UnitNode } from '../access.types';
import { OrgUnitType } from '../../org-units/entities/org-unit.entity';

const unit = (
  id: string,
  type: OrgUnitType,
  parentId: string | null,
): UnitNode => ({ id, type, parentId });

export const fixtureUnits = (): UnitNode[] => [
  unit('branch', OrgUnitType.BRANCH, null),
  unit('ras', OrgUnitType.SOCIETY, 'branch'),
  unit('pes', OrgUnitType.SOCIETY, 'branch'),
  unit('branch-it', OrgUnitType.COMMITTEE, 'branch'),
  unit('ras-it', OrgUnitType.COMMITTEE, 'ras'),
  unit('ras-branding', OrgUnitType.COMMITTEE, 'ras'),
  unit('pes-it', OrgUnitType.COMMITTEE, 'pes'),
  unit('pes-media', OrgUnitType.COMMITTEE, 'pes'),
    unit('pes-branding', OrgUnitType.COMMITTEE, 'pes'),
];

type StoredAssignment = AssignmentRecord & { userId: string; roleId: string };

export class FakeRepository implements AccessRepository {
  units = fixtureUnits();
  assignments: StoredAssignment[] = [];
  loads = 0;

  grant(
    userId: string,
    orgUnitId: string,
    extra: Partial<StoredAssignment> = {},
  ) {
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
    return this.assignments
      .filter((a) => a.roleId === roleId)
      .map((a) => a.userId);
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
