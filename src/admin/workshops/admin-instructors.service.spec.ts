// import { BadRequestException } from '@nestjs/common';
// import { Repository } from 'typeorm';
// import { AdminInstructorsService } from './admin-instructors.service';
// import { OrgUnit } from 'src/org-units/entities/org-unit.entity';
// import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';
// import { Instructor } from 'src/workshops/entities/instructor.entity';

// describe('AdminInstructorsService ownership', () => {
//   const findOrgUnit = jest.fn();
//   const orgUnitsRepository = {
//     findOne: findOrgUnit,
//   } as unknown as Repository<OrgUnit>;
//   const ownershipService = new OrgUnitOwnershipService(orgUnitsRepository);
//   const findInstructor = jest.fn();
//   const saveInstructor = jest.fn();
//   const removeInstructor = jest.fn();
//   const countInstructorImageRefs = jest.fn();
//   const instructorsRepository = {
//     findOne: findInstructor,
//     save: saveInstructor,
//     remove: removeInstructor,
//     count: countInstructorImageRefs,
//   } as unknown as Repository<Instructor>;
//   const deleteImage = jest.fn();
//   const mediaService = {
//     deleteImage,
//   };
//   const service = new AdminInstructorsService(
//     instructorsRepository,
//     mediaService as never,
//     ownershipService,
//   );

//   beforeEach(() => {
//     jest.clearAllMocks();
//   });

//   it('allows an owner update matching every linked workshop', async () => {
//     const instructor = {
//       id: 'instructor-id',
//       org_unit_id: 'old-owner',
//       workshops: [{ org_unit_id: 'new-owner' }],
//     } as Instructor;
//     findInstructor.mockResolvedValue(instructor);
//     findOrgUnit.mockResolvedValue({ id: 'new-owner', type: 'committee' });
//     saveInstructor.mockResolvedValue(instructor);

//     await expect(
//       service.update('instructor-id', { org_unit_id: 'new-owner' }),
//     ).resolves.toBe(instructor);

//     expect(saveInstructor).toHaveBeenCalledWith(instructor);
//   });

//   it('preserves ownership when the update omits org_unit_id', async () => {
//     const instructor = {
//       id: 'instructor-id',
//       org_unit_id: 'existing-owner',
//       workshops: [],
//     } as Instructor;
//     findInstructor.mockResolvedValue(instructor);
//     saveInstructor.mockResolvedValue(instructor);

//     await service.update('instructor-id', { name: 'Updated instructor' });

//     expect(instructor.org_unit_id).toBe('existing-owner');
//     expect(findOrgUnit).not.toHaveBeenCalled();
//   });

//   it('rejects an owner update that conflicts with a linked workshop', async () => {
//     findInstructor.mockResolvedValue({
//       id: 'instructor-id',
//       org_unit_id: 'old-owner',
//       workshops: [{ org_unit_id: 'workshop-owner' }],
//     } as Instructor);
//     findOrgUnit.mockResolvedValue({ id: 'new-owner', type: 'branch' });

//     await expect(
//       service.update('instructor-id', { org_unit_id: 'new-owner' }),
//     ).rejects.toBeInstanceOf(BadRequestException);

//     expect(saveInstructor).not.toHaveBeenCalled();
//   });

//   it('keeps a shared image when removing one of its instructor records', async () => {
//     const instructor = {
//       id: 'instructor-id',
//       image_public_id: 'shared-image',
//     } as Instructor;
//     findInstructor.mockResolvedValue(instructor);
//     removeInstructor.mockResolvedValue(instructor);
//     countInstructorImageRefs.mockResolvedValue(1);

//     await expect(service.remove('instructor-id')).resolves.toEqual({
//       success: true,
//     });

//     expect(countInstructorImageRefs).toHaveBeenCalledWith({
//       where: { image_public_id: 'shared-image' },
//     });
//     expect(deleteImage).not.toHaveBeenCalled();
//   });

//   it('deletes an instructor image after its final record is removed', async () => {
//     const instructor = {
//       id: 'instructor-id',
//       image_public_id: 'unique-image',
//     } as Instructor;
//     findInstructor.mockResolvedValue(instructor);
//     removeInstructor.mockResolvedValue(instructor);
//     countInstructorImageRefs.mockResolvedValue(0);

//     await service.remove('instructor-id');

//     expect(deleteImage).toHaveBeenCalledWith('unique-image');
//   });
// });
