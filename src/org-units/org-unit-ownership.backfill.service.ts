import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

interface OwnershipCountsRow {
  events: string;
  workshops: string;
  vacancies: string;
  awards: string;
  committee_categories: string;
  committee_org_units: string;
}

interface CountRow {
  count: string;
}

export interface OwnershipBackfillReport {
  vacancyAssignments: number;
  vacancyAssignmentsApplied: number;
  unresolved: {
    events: number;
    workshops: number;
    vacancies: number;
    awards: number;
    committeeCategories: number;
    committeeOrgUnits: number;
  };
}

@Injectable()
export class OrgUnitOwnershipBackfillService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async auditAndBackfill(apply = false): Promise<OwnershipBackfillReport> {
    return this.dataSource.transaction(async (manager) => {
      // Validate the single root branch.
      const branches: { id: string }[] = await manager.query(
        `SELECT id FROM org_units WHERE type = 'branch'`,
      );

      if (branches.length !== 1) {
        throw new Error(
          `Expected exactly one root branch, found ${branches.length}`,
        );
      }

      const branchOrgUnitId = branches[0].id;

      // Count vacancies that have a valid ownership mapping.
      const [assignmentCount] = await manager.query<CountRow[]>(
        `SELECT COUNT(*) AS count
         FROM vacancies v
         WHERE v.org_unit_id IS NULL
           AND (
             v.society = 'MAIN'
             OR EXISTS (
               SELECT 1
               FROM societies s
               WHERE s.code = v.society
                 AND s.org_unit_id IS NOT NULL
             )
           )`,
      );

      const vacancyAssignments = Number(assignmentCount.count);
      let vacancyAssignmentsApplied = 0;

      if (apply) {
        // MAIN vacancies belong to the root branch.
        const mainUpdates: { id: string }[] = await manager.query(
          `UPDATE vacancies
           SET org_unit_id = $1
           WHERE society = 'MAIN'
             AND org_unit_id IS NULL
           RETURNING id`,
          [branchOrgUnitId],
        );

        // Other vacancies belong to their corresponding society.
        const societyUpdates: { id: string }[] = await manager.query(
          `UPDATE vacancies v
           SET org_unit_id = s.org_unit_id
           FROM societies s
           WHERE v.society = s.code
             AND v.society <> 'MAIN'
             AND v.org_unit_id IS NULL
             AND s.org_unit_id IS NOT NULL
           RETURNING v.id`,
        );

        vacancyAssignmentsApplied = mainUpdates.length + societyUpdates.length;
      }

      const counts = await manager.query<OwnershipCountsRow[]>(
        `SELECT
           (SELECT COUNT(*) FROM events
            WHERE org_unit_id IS NULL) AS events,

           (SELECT COUNT(*) FROM workshops
            WHERE org_unit_id IS NULL) AS workshops,

           (SELECT COUNT(*) FROM vacancies v
            WHERE v.org_unit_id IS NULL
              AND NOT (
                v.society = 'MAIN'
                OR EXISTS (
                  SELECT 1
                  FROM societies s
                  WHERE s.code = v.society
                    AND s.org_unit_id IS NOT NULL
                )
              )) AS vacancies,

           (SELECT COUNT(*) FROM awards
            WHERE org_unit_id IS NULL) AS awards,

           (SELECT COUNT(*) FROM committees AS committee
            LEFT JOIN categories AS category
              ON category.id = committee.category_id
            WHERE category.id IS NULL
               OR category.type <> 'COMMITTEE') AS committee_categories,

           (SELECT COUNT(*) FROM committees AS committee
            LEFT JOIN org_units AS unit
              ON unit.id = committee.org_unit_id
            WHERE committee.org_unit_id IS NULL
               OR unit.type <> 'committee') AS committee_org_units`,
      );

      return {
        vacancyAssignments,
        vacancyAssignmentsApplied,
        unresolved: {
          events: Number(counts[0].events),
          workshops: Number(counts[0].workshops),
          vacancies: Number(counts[0].vacancies),
          awards: Number(counts[0].awards),
          committeeCategories: Number(counts[0].committee_categories),
          committeeOrgUnits: Number(counts[0].committee_org_units),
        },
      };
    });
  }
}
