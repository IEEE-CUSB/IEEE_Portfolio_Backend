import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  countInstructorsWithMultipleSocieties,
  InstructorWorkshopOwnership,
  OwnershipOrgUnit,
  planInstructorOwnership,
  planVacancyOwnershipBackfill,
  SocietyOwnershipSource,
  VacancyOwnershipSource,
} from './org-unit-ownership.backfill';

interface InstructorRow {
  id: string;
  org_unit_id: string | null;
  name: string;
  bio: string | null;
  image_url: string | null;
  image_public_id: string | null;
}

interface InstructorWorkshopRow {
  instructor_id: string;
  workshop_id: string;
  org_unit_id: string | null;
}

interface OwnershipCountsRow {
  events: string;
  workshops: string;
  vacancies: string;
  awards: string;
  instructors: string;
  committee_categories: string;
  committee_org_units: string;
}

export interface OwnershipBackfillReport {
  vacancyAssignments: number;
  vacancyAssignmentsApplied: number;
  instructorClones: number;
  instructorsWithMultipleSocieties: number;
  unresolvedInstructorWorkshopLinks: number;
  unresolved: {
    events: number;
    workshops: number;
    vacancies: number;
    awards: number;
    instructors: number;
    committeeCategories: number;
    committeeOrgUnits: number;
  };
}

@Injectable()
export class OrgUnitOwnershipBackfillService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async auditAndBackfill(apply = false): Promise<OwnershipBackfillReport> {
    return this.dataSource.transaction(async (manager) => {
      const vacancies = await manager.query<VacancyOwnershipSource[]>(
        'SELECT id, society::text AS society, org_unit_id FROM vacancies',
      );
      const societies = await manager.query<SocietyOwnershipSource[]>(
        'SELECT code, org_unit_id FROM societies',
      );
      const vacancyAssignments = planVacancyOwnershipBackfill(
        vacancies,
        societies,
      );

      const instructors = await manager.query<InstructorRow[]>(
        'SELECT id, org_unit_id, name, bio, image_url, image_public_id FROM instructors',
      );
      const instructorWorkshopRows = await manager.query<
        InstructorWorkshopRow[]
      >(
        `SELECT link.instructor_id, workshop.id AS workshop_id, workshop.org_unit_id
         FROM workshops_instructors_join AS link
         INNER JOIN workshops AS workshop ON workshop.id = link.workshop_id`,
      );
      const orgUnits = await manager.query<OwnershipOrgUnit[]>(
        'SELECT id, type, parent_id FROM org_units',
      );

      const workshopsByInstructor = new Map<
        string,
        InstructorWorkshopOwnership[]
      >();
      for (const row of instructorWorkshopRows) {
        const workshops = workshopsByInstructor.get(row.instructor_id) ?? [];
        workshops.push({
          workshopId: row.workshop_id,
          orgUnitId: row.org_unit_id,
        });
        workshopsByInstructor.set(row.instructor_id, workshops);
      }

      const plans = instructors.map((instructor) => ({
        instructor,
        workshops: workshopsByInstructor.get(instructor.id) ?? [],
        plan: planInstructorOwnership(
          instructor.org_unit_id,
          workshopsByInstructor.get(instructor.id) ?? [],
        ),
      }));
      const instructorClones = plans.reduce(
        (total, { plan }) =>
          total + plan.ownerGroups.filter((group) => !group.useOriginal).length,
        0,
      );
      const unresolvedInstructorWorkshopLinks = plans.reduce(
        (total, { plan }) => total + plan.unresolvedWorkshopIds.length,
        0,
      );
      const unmappedVacancies = vacancies.filter(
        ({ org_unit_id }) => org_unit_id === null,
      ).length;
      const plannedInstructorAssignments = plans.filter(
        ({ instructor, plan }) =>
          instructor.org_unit_id === null &&
          plan.ownerGroups.some((group) => group.useOriginal),
      ).length;
      let vacancyAssignmentsApplied = 0;

      if (apply) {
        for (const assignment of vacancyAssignments) {
          const updated = await manager.query<{ id: string }[]>(
            `UPDATE vacancies
             SET org_unit_id = $1
             WHERE id = $2 AND org_unit_id IS NULL
             RETURNING id`,
            [assignment.orgUnitId, assignment.vacancyId],
          );
          vacancyAssignmentsApplied += updated.length;
        }

        for (const { instructor, plan } of plans) {
          for (const group of plan.ownerGroups) {
            let targetInstructorId = instructor.id;

            if (group.useOriginal) {
              if (instructor.org_unit_id === null) {
                await manager.query(
                  'UPDATE instructors SET org_unit_id = $1 WHERE id = $2 AND org_unit_id IS NULL',
                  [group.orgUnitId, instructor.id],
                );
              }
            } else {
              const inserted = await manager.query<{ id: string }[]>(
                `INSERT INTO instructors
                   (name, bio, image_url, image_public_id, org_unit_id)
                 VALUES ($1, $2, $3, $4, $5)
                 RETURNING id`,
                [
                  instructor.name,
                  instructor.bio,
                  instructor.image_url,
                  instructor.image_public_id,
                  group.orgUnitId,
                ],
              );
              if (!inserted[0]) {
                throw new Error('Failed to create a scoped instructor copy');
              }
              targetInstructorId = inserted[0].id;
            }

            if (targetInstructorId !== instructor.id) {
              for (const workshopId of group.workshopIds) {
                await manager.query(
                  `UPDATE workshops_instructors_join
                   SET instructor_id = $1
                   WHERE instructor_id = $2 AND workshop_id = $3`,
                  [targetInstructorId, instructor.id, workshopId],
                );
              }
            }
          }
        }
      }

      const counts = await manager.query<OwnershipCountsRow[]>(
        `SELECT
           (SELECT COUNT(*) FROM events WHERE org_unit_id IS NULL) AS events,
           (SELECT COUNT(*) FROM workshops WHERE org_unit_id IS NULL) AS workshops,
           (SELECT COUNT(*) FROM vacancies WHERE org_unit_id IS NULL) AS vacancies,
           (SELECT COUNT(*) FROM awards WHERE org_unit_id IS NULL) AS awards,
           (SELECT COUNT(*) FROM instructors WHERE org_unit_id IS NULL) AS instructors,
           (SELECT COUNT(*) FROM committees AS committee
            LEFT JOIN categories AS category ON category.id = committee.category_id
            WHERE category.id IS NULL OR category.type <> 'COMMITTEE') AS committee_categories,
           (SELECT COUNT(*) FROM committees AS committee
            LEFT JOIN org_units AS unit ON unit.id = committee.org_unit_id
            WHERE committee.org_unit_id IS NULL OR unit.type <> 'committee') AS committee_org_units`,
      );

      return {
        vacancyAssignments: vacancyAssignments.length,
        vacancyAssignmentsApplied,
        instructorClones,
        instructorsWithMultipleSocieties: countInstructorsWithMultipleSocieties(
          workshopsByInstructor,
          orgUnits,
        ),
        unresolvedInstructorWorkshopLinks,
        unresolved: {
          events: Number(counts[0].events),
          workshops: Number(counts[0].workshops),
          vacancies: apply
            ? Number(counts[0].vacancies)
            : Math.max(0, unmappedVacancies - vacancyAssignments.length),
          awards: Number(counts[0].awards),
          instructors: apply
            ? Number(counts[0].instructors)
            : Math.max(
                0,
                Number(counts[0].instructors) - plannedInstructorAssignments,
              ),
          committeeCategories: Number(counts[0].committee_categories),
          committeeOrgUnits: Number(counts[0].committee_org_units),
        },
      };
    });
  }
}
