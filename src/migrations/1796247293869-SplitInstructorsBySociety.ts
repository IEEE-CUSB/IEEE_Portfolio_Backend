import { MigrationInterface, QueryRunner } from 'typeorm';

interface InstructorSocietyRecord {
  id: string;
  name: string;
  bio: string | null;
  image_url: string | null;
  image_public_id: string | null;
  created_at: Date;
  updated_at: Date;
  previous_society: string | null;
  societies: string[];
}

interface InsertedInstructor {
  id: string;
}

export class SplitInstructorsBySociety1796247293869 implements MigrationInterface {
  name = 'SplitInstructorsBySociety1796247293869';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "instructor_society_split_originals" (
        "original_instructor_id" uuid NOT NULL PRIMARY KEY,
        "previous_society" text
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "instructor_society_split_duplicates" (
        "duplicate_instructor_id" uuid NOT NULL PRIMARY KEY,
        "original_instructor_id" uuid NOT NULL
      )
    `);

    const instructors = (await queryRunner.query(`
      SELECT
        instructor."id",
        instructor."name",
        instructor."bio",
        instructor."image_url",
        instructor."image_public_id",
        instructor."created_at",
        instructor."updated_at",
        instructor."society"::text AS "previous_society",
        array_agg(DISTINCT workshop."society"::text ORDER BY workshop."society"::text) AS "societies"
      FROM "instructors" instructor
      INNER JOIN "workshops_instructors_join" instructor_workshop
        ON instructor_workshop."instructor_id" = instructor."id"
      INNER JOIN "workshops" workshop
        ON workshop."id" = instructor_workshop."workshop_id"
      WHERE workshop."society" IS NOT NULL
      GROUP BY instructor."id"
      ORDER BY instructor."id"
    `)) as InstructorSocietyRecord[];

    for (const instructor of instructors) {
      const { societies } = instructor;
      if (societies.length === 0) {
        continue;
      }

      const existingSociety =
        instructor.previous_society &&
        societies.includes(instructor.previous_society)
          ? instructor.previous_society
          : societies[0];

      if (societies.length === 1) {
        if (instructor.previous_society !== existingSociety) {
          await this.recordOriginal(queryRunner, instructor);
          await this.setInstructorSociety(
            queryRunner,
            instructor.id,
            existingSociety,
          );
        }
        continue;
      }

      await this.recordOriginal(queryRunner, instructor);
      await this.setInstructorSociety(
        queryRunner,
        instructor.id,
        existingSociety,
      );

      for (const society of societies) {
        if (society === existingSociety) {
          continue;
        }

        const inserted = (await queryRunner.query(
          `
            INSERT INTO "instructors" (
              "name",
              "bio",
              "image_url",
              "image_public_id",
              "society",
              "created_at",
              "updated_at"
            )
            VALUES (
              $1,
              $2,
              $3,
              $4,
              $5::"public"."instructors_society_enum",
              $6,
              $7
            )
            RETURNING "id"
          `,
          [
            instructor.name,
            instructor.bio,
            instructor.image_url,
            instructor.image_public_id,
            society,
            instructor.created_at,
            instructor.updated_at,
          ],
        )) as InsertedInstructor[];

        const duplicateId = inserted[0]?.id;
        if (!duplicateId) {
          throw new Error(
            `Failed to duplicate instructor ${instructor.id} for ${society}`,
          );
        }

        await queryRunner.query(
          `
            INSERT INTO "instructor_society_split_duplicates" (
              "duplicate_instructor_id",
              "original_instructor_id"
            )
            VALUES ($1, $2)
          `,
          [duplicateId, instructor.id],
        );

        await queryRunner.query(
          `
            UPDATE "workshops_instructors_join" instructor_workshop
            SET "instructor_id" = $1
            FROM "workshops" workshop
            WHERE instructor_workshop."instructor_id" = $2
              AND instructor_workshop."workshop_id" = workshop."id"
              AND workshop."society" = $3::"public"."workshops_society_enum"
          `,
          [duplicateId, instructor.id, society],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "workshops_instructors_join" instructor_workshop
      SET "instructor_id" = split_duplicate."original_instructor_id"
      FROM "instructor_society_split_duplicates" split_duplicate
      WHERE instructor_workshop."instructor_id" =
        split_duplicate."duplicate_instructor_id"
    `);

    await queryRunner.query(`
      UPDATE "instructors" instructor
      SET "society" =
        split_original."previous_society"::"public"."instructors_society_enum"
      FROM "instructor_society_split_originals" split_original
      WHERE instructor."id" = split_original."original_instructor_id"
    `);

    await queryRunner.query(`
      DELETE FROM "instructors"
      WHERE "id" IN (
        SELECT "duplicate_instructor_id"
        FROM "instructor_society_split_duplicates"
      )
    `);

    await queryRunner.query(`DROP TABLE "instructor_society_split_duplicates"`);
    await queryRunner.query(`DROP TABLE "instructor_society_split_originals"`);
  }

  private async recordOriginal(
    queryRunner: QueryRunner,
    instructor: InstructorSocietyRecord,
  ): Promise<void> {
    await queryRunner.query(
      `
        INSERT INTO "instructor_society_split_originals" (
          "original_instructor_id",
          "previous_society"
        )
        VALUES ($1, $2)
      `,
      [instructor.id, instructor.previous_society],
    );
  }

  private async setInstructorSociety(
    queryRunner: QueryRunner,
    instructorId: string,
    society: string,
  ): Promise<void> {
    await queryRunner.query(
      `
        UPDATE "instructors"
        SET "society" = $1::"public"."instructors_society_enum"
        WHERE "id" = $2
      `,
      [society, instructorId],
    );
  }
}
