import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lets admins choose per event or workshop whether registering needs a CV.
 * Existing rows keep today's behaviour: workshops need one, events do not.
 */
export class AddRequiresCv1797800000000 implements MigrationInterface {
  name = 'AddRequiresCv1797800000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "requires_cv" boolean NOT NULL DEFAULT false`,
    );
    await q.query(
      `ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "requires_cv" boolean NOT NULL DEFAULT true`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "workshops" DROP COLUMN IF EXISTS "requires_cv"`,
    );
    await q.query(`ALTER TABLE "events" DROP COLUMN IF EXISTS "requires_cv"`);
  }
}
