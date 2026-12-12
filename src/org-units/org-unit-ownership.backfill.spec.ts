import { OrgUnitType } from './entities/org-unit.entity';
import {
  countInstructorsWithMultipleSocieties,
  getSocietyScopeId,
  InstructorWorkshopOwnership,
  planInstructorOwnership,
  planVacancyOwnershipBackfill,
} from './org-unit-ownership.backfill';

describe('OrgUnit ownership backfill planning', () => {
  it('maps vacancy society codes only when the society exists and ownership is null', () => {
    expect(
      planVacancyOwnershipBackfill(
        [
          { id: 'ras-vacancy', society: 'RAS', org_unit_id: null },
          {
            id: 'already-owned',
            society: 'PES',
            org_unit_id: 'existing-owner',
          },
          { id: 'unknown-code', society: 'MAIN', org_unit_id: null },
          { id: 'no-society', society: null, org_unit_id: null },
        ],
        [{ code: 'RAS', org_unit_id: 'ras-org-unit' }],
      ),
    ).toEqual([{ vacancyId: 'ras-vacancy', orgUnitId: 'ras-org-unit' }]);
  });

  it('plans instructor clones by exact verified workshop owner and leaves unowned links unresolved', () => {
    expect(
      planInstructorOwnership('ras-org-unit', [
        { workshopId: 'ras-workshop', orgUnitId: 'ras-org-unit' },
        { workshopId: 'pes-workshop', orgUnitId: 'pes-org-unit' },
        { workshopId: 'unowned-workshop', orgUnitId: null },
      ]),
    ).toEqual({
      ownerGroups: [
        {
          orgUnitId: 'pes-org-unit',
          workshopIds: ['pes-workshop'],
          useOriginal: false,
        },
        {
          orgUnitId: 'ras-org-unit',
          workshopIds: ['ras-workshop'],
          useOriginal: true,
        },
      ],
      unresolvedWorkshopIds: ['unowned-workshop'],
    });
  });

  it('does not assign an unowned instructor when any linked workshop is also unowned', () => {
    const plan = planInstructorOwnership(null, [
      { workshopId: 'owned-workshop', orgUnitId: 'owner-id' },
      { workshopId: 'unowned-workshop', orgUnitId: null },
    ]);

    expect(plan.ownerGroups).toEqual([
      {
        orgUnitId: 'owner-id',
        workshopIds: ['owned-workshop'],
        useOriginal: false,
      },
    ]);
    expect(plan.unresolvedWorkshopIds).toEqual(['unowned-workshop']);
  });

  it('audits society scope through committee parents', () => {
    const orgUnits = [
      { id: 'ras', type: OrgUnitType.SOCIETY, parent_id: 'branch' },
      { id: 'pes', type: OrgUnitType.SOCIETY, parent_id: 'branch' },
      { id: 'ras-committee', type: OrgUnitType.COMMITTEE, parent_id: 'ras' },
    ];
    const instructorWorkshops = new Map<string, InstructorWorkshopOwnership[]>([
      [
        'multi-society-instructor',
        [
          { workshopId: 'ras-workshop', orgUnitId: 'ras-committee' },
          { workshopId: 'pes-workshop', orgUnitId: 'pes' },
        ],
      ],
      [
        'single-society-instructor',
        [{ workshopId: 'ras-workshop', orgUnitId: 'ras' }],
      ],
    ]);

    expect(getSocietyScopeId('ras-committee', orgUnits)).toBe('ras');
    expect(
      countInstructorsWithMultipleSocieties(instructorWorkshops, orgUnits),
    ).toBe(1);
  });
});
