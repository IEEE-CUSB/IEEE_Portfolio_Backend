import { OrgUnitType } from 'src/org-units/entities/org-unit.entity';

// export type UnitType = 'BRANCH' | 'SOCIETY' | 'COMMITTEE';

/** One org_units row. */
export interface UnitNode {
  id: string;
  type: OrgUnitType;
  parentId: string | null;
  /** Display only (GET /auth/me/access). Never used in access decisions. */
  name?: string;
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

/** One entry of GET /auth/me/access: every permission the user holds on one unit right now. */
export interface UnitAccess {
  unitId: string;
  name: string | null;
  type: OrgUnitType;
  parentId: string | null;
  permissions: string[];
}

/** An assignment expanded to concrete units. This is what gets cached. */
export interface ResolvedGrant {
  permissions: string[];
  unitIds: string[];
  startsAt: number;
  endsAt: number | null;
}
