import { NestFactory } from '@nestjs/core';
import { AppModule } from 'src/app.module';
import { OrgUnitOwnershipBackfillService } from './org-unit-ownership.backfill.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const apply = process.argv.includes('--apply');
    const report = await app
      .get(OrgUnitOwnershipBackfillService)
      .auditAndBackfill(apply);
    console.log(
      JSON.stringify(
        {
          mode: apply ? 'apply' : 'audit',
          ...report,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error('[Ownership backfill] Failed:', error);
    process.exitCode = 1;
  });
}
