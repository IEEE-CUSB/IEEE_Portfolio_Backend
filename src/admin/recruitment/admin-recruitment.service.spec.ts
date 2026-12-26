import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Repository } from 'typeorm';
import { AdminRecruitmentService } from './admin-recruitment.service';
import { OrgUnit } from 'src/org-units/entities/org-unit.entity';
import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';
import { Vacancy } from 'src/recruitment/entities/vacancy.entity';
import { VacancyQuestion } from 'src/recruitment/entities/vacancy-question.entity';
import { VacanciesRepository } from 'src/recruitment/vacancies.repository';
import { AccessService } from 'src/access/access.service';
import { RbacService } from 'src/rbac/rbac.service';

describe('AdminRecruitmentService ownership', () => {
  const findOrgUnit = jest.fn();

  const orgUnitsRepository = {
    findOne: findOrgUnit,
  } as unknown as Repository<OrgUnit>;

  const ownershipService = new OrgUnitOwnershipService(orgUnitsRepository);

  const vacancy = {
    id: 'vacancy-id',
    org_unit_id: 'owner-id',
  } as Vacancy;

  const preloadVacancy = jest.fn().mockResolvedValue(vacancy);
  const saveVacancy = jest.fn().mockResolvedValue(vacancy);
  const findVacancy = jest.fn().mockResolvedValue(vacancy);
  const findAllVacancies = jest.fn();

  const access = {
    can: jest.fn(),
    readableUnitIds: jest.fn(),
    accessibleUnitIds: jest.fn(),
  } as unknown as AccessService;

  const rbac = {
    assertCan: jest.fn().mockResolvedValue(undefined),
  } as unknown as RbacService;

  const findApplication = jest.fn();
  const findApplicationsByFile = jest.fn();

  const applicationsRepository = {
    findByIdWithUserAndVacancy: findApplication,
    findByCvFileKeyWithVacancies: findApplicationsByFile,
    findByVacancyPaginated: jest.fn(),
    findByVacancy: jest.fn(),
  } as never;

  const vacanciesRepository = {
    preload: preloadVacancy,
    save: saveVacancy,
    findById: findVacancy,
    findAllPaginated: findAllVacancies,
  } as unknown as VacanciesRepository;

  const service = new AdminRecruitmentService(
    {} as never,
    {} as never,
    vacanciesRepository,
    applicationsRepository,
    {} as never,
    {} as never,
    {} as Repository<VacancyQuestion>,
    ownershipService,
    access,
    rbac,
  );

  beforeEach(() => {
    jest.clearAllMocks();

    findOrgUnit.mockReset();

    preloadVacancy.mockResolvedValue(vacancy);
    saveVacancy.mockResolvedValue(vacancy);
    findVacancy.mockResolvedValue(vacancy);

    findAllVacancies.mockReset();
    findApplication.mockReset();
    findApplicationsByFile.mockReset();

    (rbac.assertCan as jest.Mock).mockResolvedValue(undefined);

    (access.can as jest.Mock).mockResolvedValue(false);
    (access.readableUnitIds as jest.Mock).mockResolvedValue([]);
    (access.accessibleUnitIds as jest.Mock).mockResolvedValue(['owner-id']);
  });

  it('updates an existing vacancy with a valid owner', async () => {
    findOrgUnit.mockResolvedValue({
      id: 'owner-id',
      type: 'society',
    });

    await expect(
      service.updateVacancy(
        'vacancy-id',
        { org_unit_id: 'owner-id' },
        'admin-id',
      ),
    ).resolves.toBe(vacancy);

    expect(saveVacancy).toHaveBeenCalledWith(vacancy);

    expect(rbac.assertCan).toHaveBeenCalledWith(
      'admin-id',
      'vacancy:update',
      'owner-id',
    );
  });

  it('preserves vacancy ownership when an update omits org_unit_id', async () => {
    await service.updateVacancy(
      'vacancy-id',
      { title: 'Updated vacancy' },
      'admin-id',
    );

    expect(preloadVacancy).toHaveBeenCalledWith({
      id: 'vacancy-id',
      title: 'Updated vacancy',
    });

    expect(vacancy.org_unit_id).toBe('owner-id');
    expect(findOrgUnit).not.toHaveBeenCalled();
  });

  it('rejects an invalid owner when updating an existing vacancy', async () => {
    findOrgUnit.mockResolvedValue(null);

    await expect(
      service.updateVacancy(
        'vacancy-id',
        { org_unit_id: 'owner-id' },
        'admin-id',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(saveVacancy).not.toHaveBeenCalled();
  });

  it('rejects an application status update outside the vacancy scope', async () => {
    findApplication.mockResolvedValue({
      id: 'application-id',
      status: 'PENDING',
      vacancy: { org_unit_id: 'other-unit' },
    });

    (rbac.assertCan as jest.Mock).mockRejectedValue(new ForbiddenException());

    await expect(
      service.updateApplicationStatus(
        'application-id',
        'ACCEPTED',
        undefined,
        'admin-id',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(rbac.assertCan).toHaveBeenCalledWith(
      'admin-id',
      'application:review',
      'other-unit',
    );
  });

  it('passes the authenticated user scope to the admin vacancy query', async () => {
    findAllVacancies.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0,
    });

    await service.getVacancies({} as never, 'admin-id');

    expect(findAllVacancies).toHaveBeenCalledWith({}, access, 'admin-id');
  });

  it('rejects application lists and exports outside the vacancy scope', async () => {
    findVacancy.mockResolvedValue(vacancy);

    (rbac.assertCan as jest.Mock).mockRejectedValue(new ForbiddenException());

    await expect(
      service.getApplications('vacancy-id', {} as never, 'admin-id'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(
      service.exportApplicationsToExcel(
        'vacancy-id',
        'admin-id',
        undefined,
        undefined,
        undefined,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('keeps an authorized pending status request readable', async () => {
    const application = {
      id: 'application-id',
      status: 'PENDING',
      vacancy: { org_unit_id: 'owner-id' },
    };

    findApplication.mockResolvedValue(application);

    await expect(
      service.updateApplicationStatus(
        'application-id',
        'PENDING',
        undefined,
        'admin-id',
      ),
    ).resolves.toBe(application);

    expect(rbac.assertCan).toHaveBeenCalledWith(
      'admin-id',
      'application:review',
      'owner-id',
    );
  });

  it('fails closed when an application has no organizational relationship', async () => {
    findApplication.mockResolvedValue({
      id: 'application-id',
      status: 'PENDING',
      vacancy: null,
    });

    await expect(
      service.getApplicationCv('application-id', 'admin-id'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(rbac.assertCan).toHaveBeenCalledWith(
      'admin-id',
      'application:read',
      undefined,
    );
  });

  it('re-checks scope before downloading a file', async () => {
    findApplicationsByFile.mockResolvedValue([
      { vacancy: { org_unit_id: 'other-unit' } },
    ]);

    (access.can as jest.Mock).mockResolvedValue(false);

    await expect(
      service.downloadApplicationFile(
        'applications/cv.pdf',
        { set: jest.fn(), send: jest.fn() },
        'admin-id',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(access.can).toHaveBeenCalledWith(
      'admin-id',
      'application:read',
      'other-unit',
    );
  });
});
