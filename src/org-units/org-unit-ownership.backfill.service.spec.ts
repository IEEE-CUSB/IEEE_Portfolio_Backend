import { DataSource } from 'typeorm';
import { OrgUnitOwnershipBackfillService } from './org-unit-ownership.backfill.service';

describe('OrgUnitOwnershipBackfillService', () => {
  type SqlQuery = (sql: string, parameters?: unknown[]) => Promise<unknown[]>;
  const query = jest.fn<SqlQuery>();
  const executedSql: string[] = [];
  const manager: { query: SqlQuery } = { query };
  type Transaction = (
    callback: (manager: typeof manager) => Promise<unknown>,
  ) => Promise<unknown>;
  const executeTransaction: Transaction = (callback) => callback(manager);
  const dataSource = {
    transaction: jest.fn(executeTransaction),
  } as unknown as DataSource;
  const service = new OrgUnitOwnershipBackfillService(dataSource);

  beforeEach(() => {
    jest.clearAllMocks();
    executedSql.length = 0;
  });

  function setAuditRows() {
    query.mockImplementation((sql: string) => {
      executedSql.push(sql);
      if (sql.startsWith('SELECT id, society::text')) {
        return Promise.resolve([
          { id: 'vacancy-ras', society: 'RAS', org_unit_id: null },
        ]);
      }
      if (sql.startsWith('SELECT code, org_unit_id FROM societies')) {
        return Promise.resolve([{ code: 'RAS', org_unit_id: 'ras' }]);
      }
      if (sql.startsWith('SELECT id, org_unit_id, name')) {
        return Promise.resolve([
          {
            id: 'instructor-id',
            org_unit_id: 'ras',
            name: 'Instructor',
            bio: 'Biography',
            image_url: 'https://example.test/image',
            image_public_id: 'image-id',
          },
          {
            id: 'unresolved-instructor',
            org_unit_id: null,
            name: 'Unresolved',
            bio: null,
            image_url: null,
            image_public_id: null,
          },
        ]);
      }
      if (sql.includes('FROM workshops_instructors_join AS link')) {
        return Promise.resolve([
          {
            instructor_id: 'instructor-id',
            workshop_id: 'workshop-ras',
            org_unit_id: 'ras',
          },
          {
            instructor_id: 'instructor-id',
            workshop_id: 'workshop-pes',
            org_unit_id: 'pes',
          },
          {
            instructor_id: 'unresolved-instructor',
            workshop_id: 'workshop-unowned',
            org_unit_id: null,
          },
        ]);
      }
      if (sql.startsWith('SELECT id, type, parent_id FROM org_units')) {
        return Promise.resolve([
          { id: 'ras', type: 'society', parent_id: 'branch' },
          { id: 'pes', type: 'society', parent_id: 'branch' },
        ]);
      }
      if (sql.startsWith('SELECT') && sql.includes('committee_categories')) {
        return Promise.resolve([
          {
            events: '1',
            workshops: '2',
            vacancies: '0',
            awards: '3',
            instructors: '1',
            committee_categories: '4',
            committee_org_units: '2',
          },
        ]);
      }
      if (sql.startsWith('INSERT INTO instructors')) {
        return Promise.resolve([{ id: 'instructor-pes-clone' }]);
      }
      if (sql.startsWith('UPDATE vacancies')) {
        return Promise.resolve([{ id: 'vacancy-ras' }]);
      }
      return Promise.resolve([]);
    });
  }

  it('audits without writing changes by default', async () => {
    setAuditRows();

    const report = await service.auditAndBackfill();

    expect(report.vacancyAssignments).toBe(1);
    expect(report.vacancyAssignmentsApplied).toBe(0);
    expect(report.instructorClones).toBe(1);
    expect(report.instructorsWithMultipleSocieties).toBe(1);
    expect(report.unresolvedInstructorWorkshopLinks).toBe(1);
    expect(report.unresolved).toEqual({
      events: 1,
      workshops: 2,
      vacancies: 0,
      awards: 3,
      instructors: 1,
      committeeCategories: 4,
      committeeOrgUnits: 2,
    });
    expect(
      executedSql.some((sql) => /^(UPDATE|INSERT)/i.test(sql.trim())),
    ).toBe(false);
  });

  it('maps vacancies and repoints workshop links to an instructor clone when applying', async () => {
    setAuditRows();

    const report = await service.auditAndBackfill(true);

    expect(report.vacancyAssignmentsApplied).toBe(1);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $2 AND org_unit_id IS NULL'),
      ['ras', 'vacancy-ras'],
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO instructors'),
      [
        'Instructor',
        'Biography',
        'https://example.test/image',
        'image-id',
        'pes',
      ],
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE workshops_instructors_join'),
      ['instructor-pes-clone', 'instructor-id', 'workshop-pes'],
    );
    expect(query).not.toHaveBeenCalledWith(
      expect.stringContaining('UPDATE workshops_instructors_join'),
      expect.anything(),
      'workshop-unowned',
    );
  });
});
