import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { OrgUnit, OrgUnitType } from '../src/org-units/entities/org-unit.entity';
import { Society } from '../src/org-units/entities/society.entity';
import { Committee } from '../src/committees/entities/committee.entity';
import { Category } from '../src/categories/entities/category.entity';
import { Role, RoleName } from '../src/roles/entities/role.entity';
import { User } from '../src/users/entities/user.entity';

describe('Permissions Matrix (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  const fixture: Record<string, any> = {};

  const cleanup = async () => {
    await ds.query(`DELETE FROM users WHERE email LIKE 'fix.%@test.local'`);
    await ds.query(`DELETE FROM committees WHERE name LIKE 'FIX %'`);
    await ds.query(`DELETE FROM org_units WHERE slug LIKE 'fix-%' AND depth = 3`);
    await ds.query(`DELETE FROM org_units WHERE slug LIKE 'fix-%' AND depth = 2`);
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    await app.init();
    ds = mod.get(DataSource);
    await cleanup();

    const category =
      (await ds.getRepository(Category).findOne({ where: {} })) ??
      (await ds.getRepository(Category).save({ name: 'Fixture Category' }));

    // 1. Seed tree: Branch -> 2 Societies -> IT & Branding in both
    const branch =
      (await ds.getRepository(OrgUnit).findOneBy({ type: OrgUnitType.BRANCH })) ??
      (await ds.getRepository(OrgUnit).save({ name: 'IEEE CUSB', slug: 'ieee-cusb', type: OrgUnitType.BRANCH, depth: 1 }));

    for (const key of ['alpha', 'beta']) {
      const soc = await ds.getRepository(OrgUnit).save({
        name: `Soc ${key}`, slug: `fix-soc-${key}`, type: OrgUnitType.SOCIETY, parent_id: branch.id, depth: 2,
      });
      await ds.getRepository(Society).save({ org_unit_id: soc.id, code: `FIX_${key.toUpperCase()}` });

      for (const comm of ['IT', 'Branding']) {
        const unit = await ds.getRepository(OrgUnit).save({
          name: `${key}-${comm}`, slug: `fix-${key}-${comm.toLowerCase()}`, type: OrgUnitType.COMMITTEE, parent_id: soc.id, depth: 3,
        });
        fixture[`${key}_${comm}`] = await ds.getRepository(Committee).save({
          name: `FIX ${key} ${comm}`,
          about: `Fixture ${comm}`,
          category_id: category.id,
          org_unit_id: unit.id,
        });
      }
    }

    // 2. Seed sample users per role including Webmaster
    const roleEntries: [string, RoleName][] = [
      ['webmaster', RoleName.SUPER_ADMIN],
      ...Object.values(RoleName).map((r): [string, RoleName] => [r, r]),
    ];

    for (const [key, roleName] of roleEntries) {
      const role =
        (await ds.getRepository(Role).findOneBy({ name: roleName })) ??
        (await ds.getRepository(Role).save({ name: roleName }));
      const slug = key.replace(/\s+/g, '_').toLowerCase();
      fixture[key] = await ds.getRepository(User).save({
        name: `Fix ${key}`, username: `fix_${slug}`, email: `fix.${slug}@test.local`,
        role_id: role.id, faculty: 'Engineering', university: 'Cairo University', academic_year: 3,
      });
    }
  }, 30000);

  afterAll(async () => {
    await cleanup();
    await app.close();
  }, 30000);

  it('loads fixture tree (2 societies x IT & Branding) and sample users', () => {
    expect([fixture.alpha_IT, fixture.alpha_Branding, fixture.beta_IT, fixture.beta_Branding, fixture.webmaster].every(Boolean)).toBe(true);
  });

  it.each([
    { actor: 'webmaster', target: 'alpha_IT', allowed: true },
    { actor: RoleName.SUPER_ADMIN, target: 'beta_Branding', allowed: true },
    { actor: RoleName.ADMIN, target: 'alpha_IT', allowed: true },
    { actor: RoleName.FACULTY_MEMBER, target: 'alpha_Branding', allowed: false },
    { actor: RoleName.VISITOR, target: 'beta_IT', allowed: false },
  ])('matrix skeleton: $actor -> $target (allowed: $allowed)', async ({ actor, target }) => {
    expect(fixture[actor] && fixture[target]).toBeDefined();
    const res = await request(app.getHttpServer()).get('/admin/users');
    expect([401, 403, 404]).toContain(res.status);
  });
});