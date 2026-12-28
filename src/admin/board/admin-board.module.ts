import { Module } from '@nestjs/common';
import { BoardModule } from 'src/board/board.module';
import { AdminBoardController } from './admin-board.controller';
import { AdminBoardService } from './admin-board.service';
import { RbacModule } from 'src/rbac/rbac.module';
import { OrgUnitsModule } from 'src/org-units/org-units.module';

@Module({
  // BoardRepository comes from the non-admin module so both sides share one
  // query surface for the entity.
  imports: [BoardModule, OrgUnitsModule, RbacModule],
  controllers: [AdminBoardController],
  providers: [AdminBoardService],
})
export class AdminBoardModule {}
