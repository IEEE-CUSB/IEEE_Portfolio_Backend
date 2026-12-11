import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../app.module';
import { OrgUnit, OrgUnitType } from '../entities/org-unit.entity';
import { Society } from '../entities/society.entity';
import { Committee } from '../../committees/entities/committee.entity';

interface SocietySeedConfig {
  code: 'CS' | 'RAS' | 'PES' | 'EMBS';
  name: string;
  slug: string;
  description: string;
}

const SOCIETIES_CONFIG: SocietySeedConfig[] = [
  {
    code: 'CS',
    name: 'CS IEEE CUSB',
    slug: 'cs-ieee-cusb',
    description: 'Computer Society - IEEE Cairo University Student Branch',
  },
  {
    code: 'RAS',
    name: 'RAS IEEE CUSB',
    slug: 'ras-ieee-cusb',
    description:
      'Robotics and Automation Society - IEEE Cairo University Student Branch',
  },
  {
    code: 'PES',
    name: 'PES IEEE CUSB',
    slug: 'pes-ieee-cusb',
    description:
      'Power and Energy Society - IEEE Cairo University Student Branch',
  },
  {
    code: 'EMBS',
    name: 'EMBS IEEE CUSB',
    slug: 'embs-ieee-cusb',
    description:
      'Engineering in Medicine and Biology Society - IEEE Cairo University Student Branch',
  },
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function resolveSocietyCode(
  committee: Committee,
): 'CS' | 'RAS' | 'PES' | 'EMBS' {
  const text = `${committee.name} ${committee.about ?? ''}`;

  const matches = SOCIETIES_CONFIG.filter(({ code }) =>
    new RegExp(`\\b${code}\\b`, 'i').test(text),
  );

  if (matches.length !== 1) {
    throw new Error(
      `Expected exactly one society for committee "${committee.name}", found: ${
        matches.map((s) => s.code).join(', ') || 'none'
      }`,
    );
  }

  return matches[0].code;
}

export async function seedOrgTree(dataSource: DataSource): Promise<void> {
  await dataSource.transaction(async (manager) => {
    const orgUnitRepo = manager.getRepository(OrgUnit);
    const societyRepo = manager.getRepository(Society);
    const committeeRepo = manager.getRepository(Committee);

    // 1. Seed Root Branch (depth = 1)
    let branch = await orgUnitRepo.findOne({
      where: { type: OrgUnitType.BRANCH },
    });

    if (!branch) {
      branch = orgUnitRepo.create({
        name: 'IEEE CUSB',
        slug: 'ieee-cusb',
        type: OrgUnitType.BRANCH,
        parent_id: null,
        depth: 1,
      });
      branch = await orgUnitRepo.save(branch);
      console.log(`[Seed] Created root branch: ${branch.name} (${branch.id})`);
    } else {
      console.log(
        `[Seed] Root branch already exists: ${branch.name} (${branch.id})`,
      );
    }

    // 2. Seed the 4 Societies (depth = 2)
    const societyOrgUnitMap = new Map<string, OrgUnit>();

    for (const cfg of SOCIETIES_CONFIG) {
      let society = await societyRepo.findOne({
        where: { code: cfg.code },
        relations: ['orgUnit'],
      });

      if (society && society.orgUnit) {
        societyOrgUnitMap.set(cfg.code, society.orgUnit);
        console.log(
          `[Seed] Society already exists: ${cfg.code} (${society.orgUnit.id})`,
        );
        continue;
      }

      let societyUnit = await orgUnitRepo.findOne({
        where: { slug: cfg.slug },
      });

      if (!societyUnit) {
        societyUnit = orgUnitRepo.create({
          name: cfg.name,
          slug: cfg.slug,
          type: OrgUnitType.SOCIETY,
          parent_id: branch.id,
          depth: 2,
        });
        societyUnit = await orgUnitRepo.save(societyUnit);
      }

      if (!society) {
        society = societyRepo.create({
          org_unit_id: societyUnit.id,
          code: cfg.code,
          description: cfg.description,
        });
        await societyRepo.save(society);
      }

      societyOrgUnitMap.set(cfg.code, societyUnit);
      console.log(
        `[Seed] Created society: ${cfg.code} -> OrgUnit (${societyUnit.id})`,
      );
    }

    // 3. Map every existing committee to a Committee OrgUnit (depth = 3)
    const committees = await committeeRepo.find();
    let newlyMappedCount = 0;

    for (const committee of committees) {
      const societyCode = resolveSocietyCode(committee);
      const societyOrgUnit = societyOrgUnitMap.get(societyCode);

      if (!societyOrgUnit) {
        throw new Error(`Missing OrgUnit for society: ${societyCode}`);
      }

      // Validate existing mappings
      if (committee.org_unit_id) {
        const existingOrgUnit = await orgUnitRepo.findOne({
          where: { id: committee.org_unit_id },
        });

        if (
          !existingOrgUnit ||
          existingOrgUnit.type !== OrgUnitType.COMMITTEE ||
          existingOrgUnit.parent_id !== societyOrgUnit.id ||
          existingOrgUnit.depth !== 3
        ) {
          throw new Error(
            `Invalid OrgUnit mapping for committee "${committee.name}"`,
          );
        }

        console.log(`[Seed] Committee already mapped: ${committee.name}`);
        continue;
      }

      // Create mapping for unmapped committees
      const baseSlug = `committee-${slugify(committee.name || committee.id)}`;
      let uniqueSlug = baseSlug;
      let counter = 1;

      while (await orgUnitRepo.findOne({ where: { slug: uniqueSlug } })) {
        uniqueSlug = `${baseSlug}-${counter++}`;
      }

      const committeeUnit = orgUnitRepo.create({
        name: committee.name,
        slug: uniqueSlug,
        type: OrgUnitType.COMMITTEE,
        parent_id: societyOrgUnit.id,
        depth: 3,
      });

      const savedUnit = await orgUnitRepo.save(committeeUnit);

      await committeeRepo.update(committee.id, {
        org_unit_id: savedUnit.id,
      });

      newlyMappedCount++;

      console.log(
        `[Seed] Mapped committee "${committee.name}" -> ${societyCode} (${savedUnit.id})`,
      );
    }
    // 4. Verify every existing committee maps to a unit
    const unmappedCount = await committeeRepo
      .createQueryBuilder('c')
      .where('c.org_unit_id IS NULL')
      .getCount();

    if (unmappedCount > 0) {
      throw new Error(
        `Acceptance check failed: ${unmappedCount} committee(s) still have NULL org_unit_id.`,
      );
    }

    console.log(
      `[Seed] Org tree seeding complete! Total committees: ${committees.length}, Newly mapped: ${newlyMappedCount}, Unmapped: 0.`,
    );
  });
}

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const dataSource = app.get(DataSource);
    await seedOrgTree(dataSource);
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error('[Seed] Failed to seed org tree:', err);
    process.exit(1);
  });
}
