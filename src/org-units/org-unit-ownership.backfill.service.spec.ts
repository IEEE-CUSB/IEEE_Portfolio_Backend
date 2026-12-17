import { DataSource } from 'typeorm';
import { OrgUnitOwnershipBackfillService } from './org-unit-ownership.backfill.service';
import { describe } from 'node:test';

describe('OrgUnitOwnershipBackfillService', () => {
  type SqlQuery = (sql: string, parameters?: unknown[]) => Promise<any[]>;

  const query = jest.fn<SqlQuery>();

  const manager = { query };

  const dataSource = {
    transaction: jest.fn(
      (callback: (manager: typeof manager) => Promise<unknown>) =>
        callback(manager),
    ),
  } as unknown as DataSource;

  const service = new OrgUnitOwnershipBackfillService(dataSource);

  beforeEach(() => {
    jest.clearAllMocks();

    query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT id FROM org_units')) {
        return [{ id: 'branch' }];
      }

      if (sql.includes('SELECT COUNT(*) AS count')) {
        return [{ count: '2' }];
      }

      if (sql.includes('RETURNING id')) {
        return [];
      }

      if (sql.includes('committee_categories')) {
        return [
          {
            events: '1',
            workshops: '2',
            vacancies: '0',
            awards: '3',
            committee_categories: '4',
            committee_org_units: '2',
          },
        ];
      }

      return [];
    });
  });

  it('audits without applying changes by default', async () => {
    const report = await service.auditAndBackfill();

    expect(report).toEqual({
      vacancyAssignments: 2,
      vacancyAssignmentsApplied: 0,
      unresolved: {
        events: 1,
        workshops: 2,
        vacancies: 0,
        awards: 3,
        committeeCategories: 4,
        committeeOrgUnits: 2,
      },
    });

    expect(
      query.mock.calls.some(([sql]) => /^(UPDATE|INSERT)/i.test(sql.trim())),
    ).toBe(false);
  });

  it('maps MAIN vacancies to the branch and other vacancies to their societies', async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT id FROM org_units')) {
        return [{ id: 'branch' }];
      }

      if (sql.includes('SELECT COUNT(*) AS count')) {
        return [{ count: '2' }];
      }

      if (sql.includes('SET org_unit_id = $1')) {
        return [{ id: 'main-vacancy' }];
      }

      if (sql.includes('UPDATE vacancies v')) {
        return [{ id: 'ras-vacancy' }];
      }

      if (sql.includes('committee_categories')) {
        return [
          {
            events: '0',
            workshops: '0',
            vacancies: '0',
            awards: '0',
            committee_categories: '0',
            committee_org_units: '0',
          },
        ];
      }

      return [];
    });

    const report = await service.auditAndBackfill(true);

    expect(report.vacancyAssignments).toBe(2);
    expect(report.vacancyAssignmentsApplied).toBe(2);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("WHERE society = 'MAIN'"),
      ['branch'],
    );

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE vacancies v'),
    );
  });

  it('rejects a missing or multiple root branches', async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT id FROM org_units')) {
        return [];
      }

      return [];
    });

    await expect(service.auditAndBackfill()).rejects.toThrow(
      'Expected exactly one root branch, found 0',
    );

    query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT id FROM org_units')) {
        return [{ id: 'branch-1' }, { id: 'branch-2' }];
      }

      return [];
    });

    await expect(service.auditAndBackfill()).rejects.toThrow(
      'Expected exactly one root branch, found 2',
    );
  });
});
