import { OrgUnitType } from './entities/org-unit.entity';

export interface VacancyOwnershipSource {
  id: string;
  society: string | null;
  org_unit_id: string | null;
}

export interface SocietyOwnershipSource {
  code: string;
  org_unit_id: string;
}

export interface VacancyOwnershipAssignment {
  vacancyId: string;
  orgUnitId: string;
}

export interface InstructorWorkshopOwnership {
  workshopId: string;
  orgUnitId: string | null;
}

export interface InstructorOwnerGroup {
  orgUnitId: string;
  workshopIds: string[];
  useOriginal: boolean;
}

export interface InstructorOwnershipPlan {
  ownerGroups: InstructorOwnerGroup[];
  unresolvedWorkshopIds: string[];
}

export interface OwnershipOrgUnit {
  id: string;
  type: OrgUnitType;
  parent_id: string | null;
}

export function planVacancyOwnershipBackfill(
  vacancies: VacancyOwnershipSource[],
  societies: SocietyOwnershipSource[],
): VacancyOwnershipAssignment[] {
  const orgUnitBySocietyCode = new Map(
    societies.map(({ code, org_unit_id }) => [code, org_unit_id]),
  );

  return vacancies.flatMap((vacancy) => {
    if (vacancy.org_unit_id !== null || vacancy.society === null) return [];

    const orgUnitId = orgUnitBySocietyCode.get(vacancy.society);
    return orgUnitId ? [{ vacancyId: vacancy.id, orgUnitId }] : [];
  });
}

export function planInstructorOwnership(
  instructorOrgUnitId: string | null,
  workshops: InstructorWorkshopOwnership[],
): InstructorOwnershipPlan {
  const workshopIdsByOwner = new Map<string, string[]>();
  const unresolvedWorkshopIds: string[] = [];

  for (const workshop of workshops) {
    if (workshop.orgUnitId === null) {
      unresolvedWorkshopIds.push(workshop.workshopId);
      continue;
    }

    const workshopIds = workshopIdsByOwner.get(workshop.orgUnitId) ?? [];
    workshopIds.push(workshop.workshopId);
    workshopIdsByOwner.set(workshop.orgUnitId, workshopIds);
  }

  const ownerGroups = [...workshopIdsByOwner.entries()]
    .sort(([firstOwner], [secondOwner]) =>
      firstOwner.localeCompare(secondOwner),
    )
    .map(([orgUnitId, workshopIds]) => ({ orgUnitId, workshopIds }));
  const ownerIds = ownerGroups.map(({ orgUnitId }) => orgUnitId);
  const originalOwnerGroup =
    instructorOrgUnitId !== null && workshopIdsByOwner.has(instructorOrgUnitId)
      ? instructorOrgUnitId
      : instructorOrgUnitId === null &&
          unresolvedWorkshopIds.length === 0 &&
          ownerIds.length > 0
        ? ownerIds[0]
        : null;

  return {
    ownerGroups: ownerGroups.map(({ orgUnitId, workshopIds }) => ({
      orgUnitId,
      workshopIds,
      useOriginal: orgUnitId === originalOwnerGroup,
    })),
    unresolvedWorkshopIds,
  };
}

export function getSocietyScopeId(
  orgUnitId: string,
  orgUnits: OwnershipOrgUnit[],
): string | null {
  const orgUnitById = new Map(orgUnits.map((orgUnit) => [orgUnit.id, orgUnit]));
  const orgUnit = orgUnitById.get(orgUnitId);
  if (!orgUnit) return null;

  if (orgUnit.type === OrgUnitType.SOCIETY) return orgUnit.id;
  if (orgUnit.type !== OrgUnitType.COMMITTEE || orgUnit.parent_id === null) {
    return null;
  }

  const parent = orgUnitById.get(orgUnit.parent_id);
  return parent?.type === OrgUnitType.SOCIETY ? parent.id : null;
}

export function countInstructorsWithMultipleSocieties(
  instructorWorkshops: Map<string, InstructorWorkshopOwnership[]>,
  orgUnits: OwnershipOrgUnit[],
): number {
  let count = 0;

  for (const workshops of instructorWorkshops.values()) {
    const societyIds = new Set(
      workshops
        .filter(
          (
            workshop,
          ): workshop is InstructorWorkshopOwnership & {
            orgUnitId: string;
          } => workshop.orgUnitId !== null,
        )
        .map((workshop) => getSocietyScopeId(workshop.orgUnitId, orgUnits))
        .filter((id): id is string => id !== null),
    );

    if (societyIds.size > 1) count++;
  }

  return count;
}
