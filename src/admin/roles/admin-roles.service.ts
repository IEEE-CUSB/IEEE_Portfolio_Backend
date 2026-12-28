import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateRoleDto } from 'src/roles/dto/create-role.dto';
import { UpdateRoleDto } from 'src/roles/dto/update-role.dto';
import { Role } from 'src/roles/entities/role.entity';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { RbacService } from 'src/rbac/rbac.service';
import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';

@Injectable()
export class AdminRolesService {
  constructor(
    @InjectRepository(Role)
    private readonly rolesRepository: Repository<Role>,
    private readonly orgUnitOwnershipService: OrgUnitOwnershipService,
    private readonly rbacService: RbacService,
  ) {}

  async create(createRoleDto: CreateRoleDto, userId: string) {
    await this.assertRolesPermissions(userId, 'role:create');
    const role = this.rolesRepository.create(createRoleDto);
    return this.rolesRepository.save(role);
  }

  async update(id: string, updateRoleDto: UpdateRoleDto, userId: string) {
    await this.assertRolesPermissions(userId, 'role:update');
    const role = await this.rolesRepository.preload({
      id: id,
      ...updateRoleDto,
    });

    if (!role) {
      throw new NotFoundException(ERROR_MESSAGES.ROLE_NOT_FOUND);
    }

    return this.rolesRepository.save(role);
  }

  async remove(id: string, userId: string) {
    await this.assertRolesPermissions(userId, 'role:delete');
    const result = await this.rolesRepository.delete(id);

    if (result.affected === 0) {
      throw new NotFoundException(ERROR_MESSAGES.ROLE_NOT_FOUND);
    }

    return { success: true };
  }

  private async assertRolesPermissions(
    userId: string,
    permission: 'role:create' | 'role:read' | 'role:update' | 'role:delete',
  ): Promise<void> {
    const branchId = await this.orgUnitOwnershipService.getBranchOrgUnitId();

    await this.rbacService.assertCan(userId, permission, branchId);
  }
}
