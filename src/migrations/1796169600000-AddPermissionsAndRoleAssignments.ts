import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S1-6: permissions, roles (data, not enum), role_permissions, role_assignments.
 *
 * Needs `org_units` with its BRANCH row (tasks S1-1 / S1-2) to exist first,
 * because every assignment is scoped to an org unit.
 *
 * Legacy `users.role_id` is NOT touched: Super Admin and Admin keep working
 * through AdminMiddleware exactly as before, and additionally get an equivalent
 * branch-scoped assignment for the new permission system.
 */

type Portal = 'ADMIN' | 'HR' | 'BOTH';

/** Permission catalog. [key, portal, description] */
const CATALOG: [string, Portal, string][] = [
  // ---- Content and operations (Admin portal)
  ['event:read', 'ADMIN', 'View events'],
  ['event:create', 'ADMIN', 'Create events'],
  ['event:update', 'ADMIN', 'Edit events'],
  ['event:delete', 'ADMIN', 'Delete events'],
  ['event:publish', 'ADMIN', 'Publish or unpublish events'],
  ['event:registrations:read', 'ADMIN', 'View event registrations'],
  ['event:registrations:update', 'ADMIN', 'Change event registration status'],
  ['event:registrations:bulk', 'ADMIN', 'Bulk register users to events'],
  ['workshop:read', 'ADMIN', 'View workshops'],
  ['workshop:create', 'ADMIN', 'Create workshops'],
  ['workshop:update', 'ADMIN', 'Edit workshops'],
  ['workshop:delete', 'ADMIN', 'Delete workshops'],
  ['workshop:publish', 'ADMIN', 'Publish or unpublish workshops'],
  ['workshop:registrations:read', 'ADMIN', 'View workshop registrations'],
  ['workshop:registrations:update', 'ADMIN', 'Change workshop registration status'],
  ['workshop:registrations:bulk', 'ADMIN', 'Bulk register users to workshops'],
  ['workshop:sessions:read', 'ADMIN', 'View workshop sessions'],
  ['workshop:sessions:manage', 'ADMIN', 'Create, edit, open and close workshop sessions'],
  ['workshop:attendance:manage', 'ADMIN', 'Take attendance for workshop sessions'],
  ['workshop:certificates:issue', 'ADMIN', 'Issue workshop certificates'],
  ['instructor:read', 'ADMIN', 'View instructors'],
  ['instructor:create', 'ADMIN', 'Create instructors'],
  ['instructor:update', 'ADMIN', 'Edit instructors'],
  ['instructor:delete', 'ADMIN', 'Delete instructors'],
  ['award:create', 'ADMIN', 'Create awards'],
  ['award:update', 'ADMIN', 'Edit awards'],
  ['award:delete', 'ADMIN', 'Delete awards'],
  ['committee:read', 'ADMIN', 'View committees'],
  ['committee:create', 'ADMIN', 'Create committees'],
  ['committee:update', 'ADMIN', 'Edit committees'],
  ['committee:delete', 'ADMIN', 'Delete committees'],
  ['committee:category:update', 'ADMIN', 'RESTRICTED: change a committee category (changes who can reach it)'],
  ['category:create', 'ADMIN', 'Create categories'],
  ['category:update', 'ADMIN', 'Edit categories'],
  ['category:delete', 'ADMIN', 'Delete categories'],
  ['board:create', 'ADMIN', 'Add board members'],
  ['board:update', 'ADMIN', 'Edit board members'],
  ['board:delete', 'ADMIN', 'Remove board members'],
  ['media:upload', 'ADMIN', 'Upload images and files'],
  ['media:delete', 'ADMIN', 'Delete images and files'],
  // ---- People and recruitment (HR portal)
  ['user:read', 'HR', 'View users'],
  ['user:update', 'HR', 'Edit users'],
  ['user:delete', 'HR', 'Delete users'],
  ['user:cv:download', 'HR', 'Download user CVs'],
  ['member:read', 'HR', 'View members'],
  ['member:create', 'HR', 'Add members'],
  ['member:update', 'HR', 'Edit members'],
  ['member:remove', 'HR', 'Remove members'],
  ['position:assign', 'HR', 'Assign positions'],
  ['position:end', 'HR', 'End positions'],
  ['vacancy:create', 'HR', 'Create vacancies'],
  ['vacancy:update', 'HR', 'Edit vacancies'],
  ['vacancy:delete', 'HR', 'Delete vacancies'],
  ['vacancy:open_close', 'HR', 'Open or close vacancies'],
  ['application:read', 'HR', 'View applications'],
  ['application:review', 'HR', 'Change application status'],
  ['application:export', 'HR', 'Export applications'],
  // ---- Access management (Admin portal, Access section)
  ['role:read', 'ADMIN', 'View roles'],
  ['role:create', 'ADMIN', 'Create roles'],
  ['role:update', 'ADMIN', 'Edit roles and their permissions'],
  ['role:delete', 'ADMIN', 'Delete non-system roles'],
  ['role:assign', 'ADMIN', 'Grant roles within your scope'],
  ['role:revoke', 'ADMIN', 'Revoke roles within your scope'],
  ['role:assign:president', 'ADMIN', 'RESTRICTED: assign or remove President / Chairman'],
  ['audit:read', 'ADMIN', 'Read the audit log'],
];

const ALL = CATALOG.map(([key]) => key);
const READS = ALL.filter((key) => key.endsWith(':read'));
/** Every key except the ones listed (prefix match, so 'category:' removes all category:*). */
const allExcept = (...blocked: string[]) =>
  ALL.filter((key) => !blocked.some((b) => key === b || (b.endsWith(':') && key.startsWith(b))));

// Shared bundles reused by several roles.
const COMMITTEE_HEAD = [
  'committee:read', 'committee:update', 'member:read', 'instructor:read',
  'workshop:read', 'workshop:create', 'workshop:update', 'workshop:delete', 'workshop:publish',
  'workshop:registrations:read', 'workshop:registrations:update', 'workshop:registrations:bulk',
  'workshop:sessions:read', 'workshop:sessions:manage', 'workshop:attendance:manage',
  'workshop:certificates:issue',
  'vacancy:create', 'vacancy:update', 'vacancy:open_close',
  'application:read', 'application:review',
  'media:upload', 'media:delete',
];
const COMMITTEE_VICE_HEAD = COMMITTEE_HEAD.filter(
  (key) => !['committee:update', 'workshop:delete', 'workshop:publish', 'workshop:certificates:issue'].includes(key),
);
const SUPERVISE_ONLY = [
  'committee:read', 'member:read', 'workshop:read', 'workshop:registrations:read',
  'workshop:sessions:read', 'application:read',
];

/**
 * System roles (spec section 5) and their starter permissions.
 * Roles are reusable: one "HR Officer" is assigned at RAS or at PES; scope lives
 * in role_assignments, never in the role name. Mapping is editable later as data.
 */
const ROLES: { name: string; description: string; permissions: string[] }[] = [
  // ---- Branch level
  { name: 'Super Admin', description: 'Full control of the branch and all societies, including access management', permissions: ALL },
  { name: 'Chairman', description: 'Same as President until bylaws are clarified', permissions: ALL },
  { name: 'President', description: 'Same as Chairman until bylaws are clarified', permissions: ALL },
  // LEGACY "Admin": everything it can do today under /admin, minus the Super Admin-only actions.
  { name: 'Admin', description: 'Legacy admin role (equivalent branch-wide access, minus Super Admin-only actions)', permissions: allExcept('role:assign', 'role:revoke', 'role:assign:president', 'audit:read') },
  { name: 'Branch High Board Member', description: 'Elevated read and approval rights at branch level', permissions: [...READS, 'event:publish', 'workshop:publish', 'application:review'] },
  // ---- Society level
  { name: 'Society Admin', description: 'Full control of their own society and its committees only', permissions: allExcept('role:create', 'role:update', 'role:delete', 'role:assign:president', 'category:', 'committee:category:update', 'board:') },
  { name: 'Society High Board Member', description: 'Elevated rights inside their society', permissions: [...READS, 'event:publish', 'workshop:publish', 'application:review'] },
  { name: 'Technical Manager', description: 'Supervises an assigned set of technical committees in their society', permissions: SUPERVISE_ONLY },
  { name: 'Non Tech Manager', description: 'Supervises an assigned set of non-technical committees in their society', permissions: SUPERVISE_ONLY },
  // ---- Any level (branch or society)
  { name: 'HR Head', description: 'Manage members, positions, vacancies and applications in their unit', permissions: ['user:read', 'user:cv:download', 'member:read', 'member:create', 'member:update', 'member:remove', 'position:assign', 'position:end', 'vacancy:create', 'vacancy:update', 'vacancy:delete', 'vacancy:open_close', 'application:read', 'application:review', 'application:export'] },
  { name: 'HR Officer', description: 'Day-to-day HR work in their unit', permissions: ['user:read', 'user:cv:download', 'member:read', 'member:create', 'member:update', 'vacancy:create', 'vacancy:update', 'application:read', 'application:review', 'application:export'] },
  { name: 'Committee Head', description: 'Manage their own committee only', permissions: COMMITTEE_HEAD },
  { name: 'Committee Vice Head', description: 'Help manage their own committee', permissions: COMMITTEE_VICE_HEAD },
  { name: 'Committee Member', description: 'Read access inside their own committee', permissions: ['committee:read', 'member:read', 'workshop:read', 'workshop:registrations:read', 'workshop:sessions:read'] },
  { name: 'Assigned Instructor', description: 'Sessions and attendance for their assigned workshops', permissions: ['workshop:read', 'workshop:sessions:read', 'workshop:sessions:manage', 'workshop:attendance:manage'] },
  // Category-scoped: assigned at a branch/society WITH category_id (e.g. Webmaster = IT, head of heads).
  { name: 'Section Supervisor', description: 'Manages every committee of one category under their unit (e.g. Webmaster for IT)', permissions: COMMITTEE_HEAD },
];

/** The four original enum values; down() keeps these rows. */
const LEGACY_ROLES = ['Super Admin', 'Admin', 'Faculty Member', 'Visitor'];

export class AddPermissionsAndRoleAssignments1796169600000 implements MigrationInterface {
  name = 'AddPermissionsAndRoleAssignments1796169600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 0. Pre-check: the org tree must exist (S1-1 / S1-2).
    const [{ has_units }] = await queryRunner.query(
      `SELECT to_regclass('public.org_units') IS NOT NULL AS has_units`,
    );
    if (!has_units) {
      throw new Error('org_units table is missing: run the org_units migrations (S1-1, S1-2) first.');
    }
    const branch = await queryRunner.query(
      `SELECT id FROM "org_units" WHERE "type"::text = 'BRANCH' LIMIT 1`,
    );
    if (branch.length === 0) {
      throw new Error('No BRANCH row in org_units: seed the org tree (S1-2) first.');
    }
    const branchId: string = branch[0].id;

    // 1. roles: enum name -> text, so new roles are just rows. Add is_system.
    await queryRunner.query(`ALTER TABLE "roles" ALTER COLUMN "name" TYPE character varying USING "name"::text`);
    await queryRunner.query(`DROP TYPE "public"."roles_name_enum"`);
    await queryRunner.query(`ALTER TABLE "roles" ADD "is_system" boolean NOT NULL DEFAULT false`);

    // 2. permissions: the catalog of atomic actions.
    await queryRunner.query(`CREATE TYPE "public"."permissions_portal_enum" AS ENUM('ADMIN', 'HR', 'BOTH')`);
    await queryRunner.query(`
      CREATE TABLE "permissions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "key" character varying NOT NULL,
        "description" character varying,
        "portal" "public"."permissions_portal_enum" NOT NULL DEFAULT 'ADMIN',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_permissions_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_permissions_key" UNIQUE ("key")
      )`);

    // 3. role_permissions: which permissions each role bundles.
    await queryRunner.query(`
      CREATE TABLE "role_permissions" (
        "role_id" uuid NOT NULL,
        "permission_id" uuid NOT NULL,
        CONSTRAINT "PK_role_permissions" PRIMARY KEY ("role_id", "permission_id"),
        CONSTRAINT "FK_role_permissions_role" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_role_permissions_permission" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_role_permissions_permission" ON "role_permissions" ("permission_id")`);

    // 4. role_assignments: who holds which role, where (scope), and when.
    await queryRunner.query(`
      CREATE TABLE "role_assignments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "role_id" uuid NOT NULL,
        "org_unit_id" uuid NOT NULL,
        "inherit_down" boolean NOT NULL DEFAULT false,
        "category_id" uuid,
        "starts_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "ends_at" TIMESTAMP WITH TIME ZONE,
        "granted_by" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_role_assignments_id" PRIMARY KEY ("id"),
        -- a category filter only makes sense on a grant that reaches down to committees
        CONSTRAINT "CHK_role_assignments_category_inherit" CHECK ("category_id" IS NULL OR "inherit_down" = true),
        CONSTRAINT "CHK_role_assignments_dates" CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at"),
        CONSTRAINT "FK_role_assignments_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_role_assignments_role" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_role_assignments_org_unit" FOREIGN KEY ("org_unit_id") REFERENCES "org_units"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_role_assignments_category" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_role_assignments_granted_by" FOREIGN KEY ("granted_by") REFERENCES "users"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_role_assignments_user" ON "role_assignments" ("user_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_role_assignments_org_unit" ON "role_assignments" ("org_unit_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_role_assignments_role" ON "role_assignments" ("role_id")`);

    // 5. Category rules that need other tables. A CHECK cannot read other tables
    //    in Postgres, so triggers enforce them:
    //    - the unit of a category grant must be BRANCH or SOCIETY
    //    - the category must be a COMMITTEE category
    await queryRunner.query(`
      CREATE FUNCTION "role_assignments_check_category"() RETURNS trigger AS $$
      DECLARE
        unit_type text;
        cat_type text;
      BEGIN
        IF NEW.category_id IS NULL THEN
          RETURN NEW;
        END IF;

        SELECT "type"::text INTO unit_type FROM "org_units" WHERE "id" = NEW.org_unit_id;
        IF unit_type IS DISTINCT FROM 'BRANCH' AND unit_type IS DISTINCT FROM 'SOCIETY' THEN
          RAISE EXCEPTION 'A category-scoped assignment must be at a BRANCH or SOCIETY unit (got %)', unit_type
            USING ERRCODE = 'check_violation';
        END IF;

        SELECT "type"::text INTO cat_type FROM "categories" WHERE "id" = NEW.category_id;
        IF cat_type IS DISTINCT FROM 'COMMITTEE' THEN
          RAISE EXCEPTION 'A category-scoped assignment needs a COMMITTEE category (got %)', cat_type
            USING ERRCODE = 'check_violation';
        END IF;

        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`);
    await queryRunner.query(`
      CREATE TRIGGER "trg_role_assignments_check_category"
      BEFORE INSERT OR UPDATE OF "category_id", "org_unit_id" ON "role_assignments"
      FOR EACH ROW EXECUTE FUNCTION "role_assignments_check_category"()`);

    //    Close the back door: a category used by a grant cannot stop being COMMITTEE.
    await queryRunner.query(`
      CREATE FUNCTION "categories_block_type_change_if_granted"() RETURNS trigger AS $$
      BEGIN
        IF NEW.type::text <> 'COMMITTEE'
           AND EXISTS (SELECT 1 FROM "role_assignments" WHERE "category_id" = NEW.id) THEN
          RAISE EXCEPTION 'Category % is used by role assignments and must stay a COMMITTEE category', NEW.id
            USING ERRCODE = 'check_violation';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`);
    await queryRunner.query(`
      CREATE TRIGGER "trg_categories_block_type_change_if_granted"
      BEFORE UPDATE OF "type" ON "categories"
      FOR EACH ROW EXECUTE FUNCTION "categories_block_type_change_if_granted"()`);

    // 6. Seed the permission catalog (one statement, arrays unnested).
    await queryRunner.query(
      `INSERT INTO "permissions" ("key", "portal", "description")
       SELECT * FROM unnest($1::text[], $2::"public"."permissions_portal_enum"[], $3::text[])
       ON CONFLICT ("key") DO NOTHING`,
      [CATALOG.map((p) => p[0]), CATALOG.map((p) => p[1]), CATALOG.map((p) => p[2])],
    );

    // 7. Seed system roles (existing Super Admin / Admin rows keep their ids,
    //    so users.role_id is untouched) and link their permissions.
    for (const role of ROLES) {
      await queryRunner.query(
        `INSERT INTO "roles" ("name", "description", "is_system") VALUES ($1, $2, true)
         ON CONFLICT ("name") DO UPDATE SET "is_system" = true`,
        [role.name, role.description],
      );
      await queryRunner.query(
        `INSERT INTO "role_permissions" ("role_id", "permission_id")
         SELECT r."id", p."id" FROM "roles" r JOIN "permissions" p ON p."key" = ANY($2::text[])
         WHERE r."name" = $1
         ON CONFLICT DO NOTHING`,
        [role.name, role.permissions],
      );
    }

    // 8. Map today's admins: everyone whose legacy role is Super Admin or Admin
    //    gets the same role at the Branch, inherit_down = true (= branch-wide, as today).
    await queryRunner.query(
      `INSERT INTO "role_assignments" ("user_id", "role_id", "org_unit_id", "inherit_down", "starts_at", "granted_by")
       SELECT u."id", u."role_id", $1, true, now(), NULL
       FROM "users" u
       JOIN "roles" r ON r."id" = u."role_id"
       WHERE r."name" IN ('Super Admin', 'Admin')
         AND NOT EXISTS (
           SELECT 1 FROM "role_assignments" ra
           WHERE ra."user_id" = u."id" AND ra."role_id" = u."role_id"
             AND ra."org_unit_id" = $1 AND ra."category_id" IS NULL
         )`,
      [branchId],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS "trg_categories_block_type_change_if_granted" ON "categories"`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS "categories_block_type_change_if_granted"()`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS "trg_role_assignments_check_category" ON "role_assignments"`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS "role_assignments_check_category"()`);
    await queryRunner.query(`DROP TABLE "role_assignments"`);
    await queryRunner.query(`DROP TABLE "role_permissions"`);
    await queryRunner.query(`DROP TABLE "permissions"`);
    await queryRunner.query(`DROP TYPE "public"."permissions_portal_enum"`);

    // Remove the roles this migration added. Fails (FK) if a user's legacy role_id points at one.
    await queryRunner.query(`DELETE FROM "roles" WHERE NOT ("name" = ANY($1::text[]))`, [LEGACY_ROLES]);
    await queryRunner.query(`ALTER TABLE "roles" DROP COLUMN "is_system"`);
    await queryRunner.query(
      `CREATE TYPE "public"."roles_name_enum" AS ENUM('Super Admin', 'Admin', 'Faculty Member', 'Visitor')`,
    );
    await queryRunner.query(
      `ALTER TABLE "roles" ALTER COLUMN "name" TYPE "public"."roles_name_enum" USING "name"::"public"."roles_name_enum"`,
    );
  }
}
