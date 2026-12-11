import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { AdminInstructorsService } from './admin-instructors.service';
import { OrgUnit } from 'src/org-units/entities/org-unit.entity';
import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';
import { Instructor } from 'src/workshops/entities/instructor.entity';

describe('AdminInstructorsService ownership', () => {
  const findOrgUnit = jest.fn();
  const orgUnitsRepository = {
    findOne: findOrgUnit,
  } as unknown as Repository<OrgUnit>;
  const ownershipService = new OrgUnitOwnershipService(orgUnitsRepository);
  const findInstructor = jest.fn();
  const saveInstructor = jest.fn();
  const instructorsRepository = {
    findOne: findInstructor,
    save: saveInstructor,
  } as unknown as Repository<Instructor>;
  const service = new AdminInstructorsService(
    instructorsRepository,
    {} as never,
    ownershipService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('allows an owner update matching every linked workshop', async () => {
    const instructor = {
      id: 'instructor-id',
      org_unit_id: 'old-owner',
      workshops: [{ org_unit_id: 'new-owner' }],
    } as Instructor;
    findInstructor.mockResolvedValue(instructor);
    findOrgUnit.mockResolvedValue({ id: 'new-owner', type: 'committee' });
    saveInstructor.mockResolvedValue(instructor);

    await expect(
      service.update('instructor-id', { org_unit_id: 'new-owner' }),
    ).resolves.toBe(instructor);

    expect(saveInstructor).toHaveBeenCalledWith(instructor);
  });

  it('rejects an owner update that conflicts with a linked workshop', async () => {
    findInstructor.mockResolvedValue({
      id: 'instructor-id',
      org_unit_id: 'old-owner',
      workshops: [{ org_unit_id: 'workshop-owner' }],
    } as Instructor);
    findOrgUnit.mockResolvedValue({ id: 'new-owner', type: 'branch' });

    await expect(
      service.update('instructor-id', { org_unit_id: 'new-owner' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(saveInstructor).not.toHaveBeenCalled();
  });
});
