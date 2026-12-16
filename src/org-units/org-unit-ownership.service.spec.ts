// import { BadRequestException } from '@nestjs/common';
// import { Repository } from 'typeorm';
// import { OrgUnit, OrgUnitType } from './entities/org-unit.entity';
// import { OrgUnitOwnershipService } from './org-unit-ownership.service';

// describe('OrgUnitOwnershipService', () => {
//   const findOrgUnit = jest.fn();
//   const orgUnitsRepository = {
//     findOne: findOrgUnit,
//   } as unknown as Repository<OrgUnit>;
//   const service = new OrgUnitOwnershipService(orgUnitsRepository);

//   beforeEach(() => {
//     jest.clearAllMocks();
//   });

//   describe('assertOwnerType', () => {
//     it.each([
//       ['event', OrgUnitType.BRANCH],
//       ['event', OrgUnitType.SOCIETY],
//       ['event', OrgUnitType.COMMITTEE],
//       ['workshop', OrgUnitType.BRANCH],
//       ['workshop', OrgUnitType.SOCIETY],
//       ['workshop', OrgUnitType.COMMITTEE],
//       ['vacancy', OrgUnitType.BRANCH],
//       ['vacancy', OrgUnitType.SOCIETY],
//       ['award', OrgUnitType.BRANCH],
//       ['award', OrgUnitType.SOCIETY],
//       ['award', OrgUnitType.COMMITTEE],
//       ['instructor', OrgUnitType.BRANCH],
//       ['instructor', OrgUnitType.SOCIETY],
//       ['instructor', OrgUnitType.COMMITTEE],
//     ] as const)('accepts %s ownership by %s', async (resource, type) => {
//       findOrgUnit.mockResolvedValue({ id: 'owner-id', type });

//       await expect(
//         service.assertOwnerType('owner-id', resource),
//       ).resolves.toBeUndefined();
//     });

//     it('rejects committee ownership for vacancies', async () => {
//       findOrgUnit.mockResolvedValue({
//         id: 'owner-id',
//         type: OrgUnitType.COMMITTEE,
//       });

//       await expect(
//         service.assertOwnerType('owner-id', 'vacancy'),
//       ).rejects.toBeInstanceOf(BadRequestException);
//     });

//     it.each(['event', 'workshop', 'vacancy', 'award', 'instructor'] as const)(
//       'rejects an unsupported owner type for %s',
//       async (resource) => {
//         findOrgUnit.mockResolvedValue({
//           id: 'owner-id',
//           type: 'unsupported',
//         });

//         await expect(
//           service.assertOwnerType('owner-id', resource),
//         ).rejects.toBeInstanceOf(BadRequestException);
//       },
//     );

//     it('rejects a nonexistent organization unit', async () => {
//       findOrgUnit.mockResolvedValue(null);

//       await expect(
//         service.assertOwnerType('missing-id', 'event'),
//       ).rejects.toBeInstanceOf(BadRequestException);
//     });

//     it('allows a null owner without querying the repository', async () => {
//       await expect(
//         service.assertOwnerType(null, 'event'),
//       ).resolves.toBeUndefined();

//       expect(findOrgUnit).not.toHaveBeenCalled();
//     });
//   });

//   describe('assertInstructorWorkshopScopes', () => {
//     it('allows instructors and workshops in the same scope', () => {
//       expect(() =>
//         service.assertInstructorWorkshopScopes(
//           [{ org_unit_id: 'owner-id' }],
//           'owner-id',
//         ),
//       ).not.toThrow();
//     });

//     it('allows an unowned instructor and workshop', () => {
//       expect(() =>
//         service.assertInstructorWorkshopScopes([{ org_unit_id: null }], null),
//       ).not.toThrow();
//     });

//     it('rejects different scopes and ownership present on only one side', () => {
//       expect(() =>
//         service.assertInstructorWorkshopScopes(
//           [{ org_unit_id: 'instructor-owner' }],
//           'workshop-owner',
//         ),
//       ).toThrow(BadRequestException);

//       expect(() =>
//         service.assertInstructorWorkshopScopes(
//           [{ org_unit_id: null }],
//           'workshop-owner',
//         ),
//       ).toThrow(BadRequestException);
//     });
//   });
// });
