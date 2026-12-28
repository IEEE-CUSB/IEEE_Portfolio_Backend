import { Module } from '@nestjs/common';
import { AwardsModule } from 'src/awards/awards.module';
import { AdminAwardsController } from 'src/decorators/human-text.decorator';
import { AdminAwardsService } from './admin-awards.service';
import { OrgUnitsModule } from 'src/org-units/org-units.module';
import { RbacModule } from 'src/rbac/rbac.module';

@Module({
  // AwardsRepository comes from the non-admin module so both sides share one
  // query surface for the entity.
  imports: [AwardsModule, OrgUnitsModule, RbacModule],
  controllers: [AdminAwardsController],
  providers: [AdminAwardsService],
})
export class AdminAwardsModule {}
