import { Module } from '@nestjs/common';
import { RbacService } from './rbac.service';
import { RbacController } from './rbac.controller';
import { PermissionGuard } from './permission.guard';
import { RBAC_MODE, resolveRbacMode } from './rbac-mode';

@Module({
  providers: [
    PermissionGuard,
    { provide: RBAC_MODE, useFactory: () => resolveRbacMode() },
    RbacService,
  ],
  exports: [PermissionGuard, RbacService, RBAC_MODE],
})
export class RbacModule {}
