import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrgUnit } from './entities/org-unit.entity';
import { Society } from './entities/society.entity';


@Module({
  imports: [TypeOrmModule.forFeature([OrgUnit, Society])],
  exports: [TypeOrmModule],
})
export class OrgUnitsModule {}