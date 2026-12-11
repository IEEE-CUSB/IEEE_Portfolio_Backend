import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrgUnit } from './entities/org-unit.entity';
import { Society } from './entities/society.entity';
import { OrgUnitOwnershipService } from './org-unit-ownership.service';

@Module({
  imports: [TypeOrmModule.forFeature([OrgUnit, Society])],
  providers: [OrgUnitOwnershipService],
  exports: [TypeOrmModule, OrgUnitOwnershipService],
})
export class OrgUnitsModule {}
