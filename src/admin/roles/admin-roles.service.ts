import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateRoleDto } from 'src/roles/dto/create-role.dto';
import { UpdateRoleDto } from 'src/roles/dto/update-role.dto';
import { Role } from 'src/roles/entities/role.entity';
import { In, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { RbacService } from 'src/rbac/rbac.service';
import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';
import { AccessService } from 'src/access/access.service';
import { Permission } from 'src/roles/entities/permission.entity';
import { CreateCustomRoleDto } from './dto/create-custom-role.dto';

@Injectable()
export class AdminRolesService {
  constructor(
    @InjectRepository(Role)
    private readonly rolesRepository: Repository<Role>,
    private readonly orgUnitOwnershipService: OrgUnitOwnershipService,
    private readonly rbacService: RbacService,

    // private readonly roles: Repository<Role>,
    @InjectRepository(Permission)
    private readonly permissions: Repository<Permission>,
    private readonly access: AccessService,
  ) {}

  // async create(createRoleDto: CreateRoleDto, userId: string) {
  //   await this.assertRolesPermissions(userId, 'role:create');
  //   const role = this.rolesRepository.create(createRoleDto);
  //   return this.rolesRepository.save(role);
  // }

  /**
   * The actor needs role:create and every permission in the new role, each on
   * at least one unit. WHERE the role can be granted is checked per unit later,
   * by RoleAssignmentsService.grant().
   * Checked in every RBAC_MODE on purpose.
   */
  async create(actorId: string, dto: CreateCustomRoleDto): Promise<Role> {
    for (const key of new Set(['role:create', ...dto.permissions])) {
      const units = await this.access.accessibleUnitIds(actorId, key);
      if (units.length === 0) {
        throw new ForbiddenException(ERROR_MESSAGES.FORBIDDEN_ACTION);
      }
    }

    const permissions = await this.permissions.findBy({
      key: In(dto.permissions),
    });
    if (permissions.length !== dto.permissions.length) {
      throw new BadRequestException('Unknown permission key');
    }

    const name = dto.name.trim();
    const taken = await this.rolesRepository
      .createQueryBuilder('role')
      .where('LOWER(role.name) = LOWER(:name)', { name })
      .getExists();
    if (taken) {
      throw new ConflictException(ERROR_MESSAGES.ROLE_ALREADY_EXISTS);
    }

    return this.rolesRepository.save(
      this.rolesRepository.create({
        name,
        description: dto.description,
        is_system: false,
        permissions,
      }),
    );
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
    permission: 'role:read' | 'role:update' | 'role:delete',
  ): Promise<void> {
    const branchId = await this.orgUnitOwnershipService.getBranchOrgUnitId();

    await this.rbacService.assertCan(userId, permission, branchId);
  }
}
