import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { AdminRecruitmentService } from './admin-recruitment.service';
import { OrgUnit } from 'src/org-units/entities/org-unit.entity';
import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';
import { Vacancy } from 'src/recruitment/entities/vacancy.entity';
import { VacancyQuestion } from 'src/recruitment/entities/vacancy-question.entity';
import { VacanciesRepository } from 'src/recruitment/vacancies.repository';

describe('AdminRecruitmentService ownership', () => {
  const findOrgUnit = jest.fn();
  const orgUnitsRepository = {
    findOne: findOrgUnit,
  } as unknown as Repository<OrgUnit>;
  const ownershipService = new OrgUnitOwnershipService(orgUnitsRepository);
  const vacancy = { id: 'vacancy-id', org_unit_id: 'owner-id' } as Vacancy;
  const preloadVacancy = jest.fn().mockResolvedValue(vacancy);
  const saveVacancy = jest.fn().mockResolvedValue(vacancy);
  const findVacancy = jest.fn().mockResolvedValue(vacancy);
  const vacanciesRepository = {
    preload: preloadVacancy,
    save: saveVacancy,
    findById: findVacancy,
  } as unknown as VacanciesRepository;

  const service = new AdminRecruitmentService(
    {} as never,
    {} as never,
    vacanciesRepository,
    {} as never,
    {} as never,
    {} as never,
    {} as Repository<VacancyQuestion>,
    ownershipService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    preloadVacancy.mockResolvedValue(vacancy);
    saveVacancy.mockResolvedValue(vacancy);
    findVacancy.mockResolvedValue(vacancy);
  });

  it('updates an existing vacancy with a valid owner', async () => {
    findOrgUnit.mockResolvedValue({ id: 'owner-id', type: 'society' });

    await expect(
      service.updateVacancy('vacancy-id', { org_unit_id: 'owner-id' }),
    ).resolves.toBe(vacancy);

    expect(saveVacancy).toHaveBeenCalledWith(vacancy);
  });

  it('preserves vacancy ownership when an update omits org_unit_id', async () => {
    await service.updateVacancy('vacancy-id', { title: 'Updated vacancy' });

    expect(preloadVacancy).toHaveBeenCalledWith({
      id: 'vacancy-id',
      title: 'Updated vacancy',
    });
    expect(vacancy.org_unit_id).toBe('owner-id');
    expect(findOrgUnit).not.toHaveBeenCalled();
  });

  it('rejects an invalid owner when updating an existing vacancy', async () => {
    // findOrgUnit.mockResolvedValue({ id: 'owner-id', type: 'committee' });

    findOrgUnit.mockResolvedValue(null);
    await expect(
      service.updateVacancy('vacancy-id', { org_unit_id: 'owner-id' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(saveVacancy).not.toHaveBeenCalled();
  });
});
