import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrgUnit } from './entities/org-unit.entity';
import { Society } from './entities/society.entity';
import { OrgUnitOwnershipService } from './org-unit-ownership.service';
import { OrgUnitOwnershipBackfillService } from './org-unit-ownership.backfill.service';

@Module({
  imports: [TypeOrmModule.forFeature([OrgUnit, Society])],
  providers: [OrgUnitOwnershipService, OrgUnitOwnershipBackfillService],
  exports: [
    TypeOrmModule,
    OrgUnitOwnershipService,
    OrgUnitOwnershipBackfillService,
  ],
})
export class OrgUnitsModule {}
