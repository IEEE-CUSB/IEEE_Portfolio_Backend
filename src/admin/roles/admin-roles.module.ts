import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Role } from 'src/roles/entities/role.entity';
import { AdminRolesController } from './admin-roles.controller';
import { AdminRolesService } from './admin-roles.service';
import { RbacModule } from 'src/rbac/rbac.module';
import { OrgUnitsModule } from 'src/org-units/org-units.module';
import { Permission } from 'src/roles/entities/permission.entity';
import { AccessModule } from 'src/access/access.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Role, Permission]),
    OrgUnitsModule,
    RbacModule,
    AccessModule,
  ],
  controllers: [AdminRolesController],
  providers: [AdminRolesService],
  exports: [AdminRolesService],
})
export class AdminRolesModule {}
