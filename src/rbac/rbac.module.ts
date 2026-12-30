import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RbacService } from './rbac.service';
import { PermissionGuard } from './helpers/permission.guard';
import { RBAC_MODE, resolveRbacMode } from './helpers/rbac-mode';
import { RoleAssignmentsService } from './role-assignments.service';
import { RoleAssignmentsRepository } from './role-assignments.repository';
import { Role } from 'src/roles/entities/role.entity';
import { RoleAssignment } from 'src/roles/entities/role-assignment.entity';
import { AuditLog } from 'src/roles/entities/audit-log.entity';
import { OrgUnit } from 'src/org-units/entities/org-unit.entity';
import { User } from 'src/users/entities/user.entity';
import { RbacController } from './rbac.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Role, RoleAssignment, AuditLog, OrgUnit, User]),
  ],
  controllers: [RbacController],
  providers: [
    PermissionGuard,
    { provide: RBAC_MODE, useFactory: () => resolveRbacMode() },
    RbacService,
    RoleAssignmentsRepository,
    RoleAssignmentsService,
  ],
  exports: [PermissionGuard, RbacService, RBAC_MODE, RoleAssignmentsService],
})
export class RbacModule {}
