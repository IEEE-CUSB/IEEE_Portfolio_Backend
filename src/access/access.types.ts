import { OrgUnitType } from 'src/org-units/entities/org-unit.entity';

// export type UnitType = 'BRANCH' | 'SOCIETY' | 'COMMITTEE';

/** One org_units row. */
export interface UnitNode {
  id: string;
  type: OrgUnitType;
  parentId: string | null;
}

/** One role_assignments row plus the permission keys of its role. */
export interface AssignmentRecord {
  id: string;
  orgUnitId: string;
  inheritDown: boolean;
  startsAt: Date;
  endsAt: Date | null;
  permissions: string[];
}

/** An assignment expanded to concrete units. This is what gets cached. */
export interface ResolvedGrant {
  permissions: string[];
  unitIds: string[];
  startsAt: number;
  endsAt: number | null;
}
