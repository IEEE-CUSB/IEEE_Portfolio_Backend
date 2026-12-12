import { BadRequestException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { AdminWorkshopsService } from './admin-workshops.service';
import { CreateWorkshopDto } from './dto/create-workshop.dto';
import { OrgUnit } from 'src/org-units/entities/org-unit.entity';
import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';
import { Instructor } from 'src/workshops/entities/instructor.entity';
import { Workshop } from 'src/workshops/entities/workshop.entity';

describe('AdminWorkshopsService ownership', () => {
  const findOrgUnit = jest.fn();
  const orgUnitsRepository = {
    findOne: findOrgUnit,
  } as unknown as Repository<OrgUnit>;
  const ownershipService = new OrgUnitOwnershipService(orgUnitsRepository);
  const findWorkshop = jest.fn();
  const workshopsRepository = {
    findOne: findWorkshop,
  } as unknown as Repository<Workshop>;
  const findInstructors = jest.fn();
  const instructorsRepository = {
    find: findInstructors,
  } as unknown as Repository<Instructor>;
  const saveWorkshop = jest.fn();
  const transaction = jest.fn(
    (callback: (manager: { save: jest.Mock }) => Promise<unknown>) =>
      callback({ save: saveWorkshop }),
  );
  const dataSource = { transaction } as unknown as DataSource;
  const service = new AdminWorkshopsService(
    workshopsRepository,
    instructorsRepository,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    dataSource,
    {} as never,
    ownershipService,
  );
  const currentUser = { id: 'user-id' };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects creating a workshop with an instructor from another scope', async () => {
    findOrgUnit.mockResolvedValue({
      id: 'workshop-owner',
      type: 'branch',
    });
    findInstructors.mockResolvedValue([
      { id: 'instructor-id', org_unit_id: 'instructor-owner' },
    ]);

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const dayAfterTomorrow = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const dto: CreateWorkshopDto = {
      title: 'Workshop title',
      description: 'Workshop description',
      content: [],
      location: 'Cairo',
      start_time: tomorrow.toISOString(),
      end_time: dayAfterTomorrow.toISOString(),
      registration_deadline: new Date().toISOString(),
      capacity: 10,
      org_unit_id: 'workshop-owner',
      instructor_ids: ['instructor-id'],
    };

    await expect(
      service.create(dto, currentUser as never),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('validates existing instructor scopes when the workshop owner changes', async () => {
    const workshop = {
      id: 'workshop-id',
      org_unit_id: 'old-owner',
      instructors: [{ id: 'instructor-id', org_unit_id: 'instructor-owner' }],
      start_time: new Date(Date.now() + 24 * 60 * 60 * 1000),
      end_time: new Date(Date.now() + 48 * 60 * 60 * 1000),
      registration_deadline: new Date(),
    } as Workshop;
    findWorkshop.mockResolvedValue(workshop);
    findOrgUnit.mockResolvedValue({
      id: 'new-owner',
      type: 'society',
    });

    await expect(
      service.update('workshop-id', { org_unit_id: 'new-owner' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('preserves workshop ownership when an update omits org_unit_id', async () => {
    const workshop = {
      id: 'workshop-id',
      org_unit_id: 'existing-owner',
      instructors: [],
      start_time: new Date(Date.now() + 24 * 60 * 60 * 1000),
      end_time: new Date(Date.now() + 48 * 60 * 60 * 1000),
      registration_deadline: new Date(),
    } as Workshop;
    findWorkshop.mockResolvedValue(workshop);
    await service.update('workshop-id', { title: 'Updated workshop' });

    expect(workshop.org_unit_id).toBe('existing-owner');
    expect(saveWorkshop).toHaveBeenCalledWith(workshop);
    expect(findOrgUnit).not.toHaveBeenCalled();
  });
});
