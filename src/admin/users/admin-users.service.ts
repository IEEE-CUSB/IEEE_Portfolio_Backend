import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository, SelectQueryBuilder } from 'typeorm';
import { AccessService } from 'src/access/access.service';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { MediaService } from 'src/media/media.service';
import {
  Membership,
  MembershipStatus,
} from 'src/memberships/entities/membership.entity';
import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';
import { RBAC_MODE } from 'src/rbac/helpers/rbac-mode';
import type { RbacMode } from 'src/rbac/helpers/rbac-mode';
import { RolesService } from 'src/roles/roles.service';
import { StorageService } from 'src/storage/storage.service';
import { User } from 'src/users/entities/user.entity';
import { UsersService } from 'src/users/users.service';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';

/** null = every user. Otherwise only members of these units. */
type Scope = string[] | null;

// A membership counts only while it is active and inside its term.
const CURRENT = `m.status = :active
  AND (m.starts_at IS NULL OR m.starts_at <= NOW())
  AND (m.ends_at IS NULL OR m.ends_at > NOW())`;

@Injectable()
export class AdminUsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Membership)
    private readonly membershipsRepository: Repository<Membership>,
    private readonly mediaService: MediaService,
    private readonly storageService: StorageService,
    private readonly rolesService: RolesService,
    private readonly usersService: UsersService,
    private readonly access: AccessService,
    private readonly orgUnits: OrgUnitOwnershipService,
    @Inject(RBAC_MODE) private readonly mode: RbacMode,
  ) {}

  async findAll(
    actorId: string,
    page: number,
    limit: number,
    search?: string,
    email?: string,
    username?: string,
    roleId?: string,
    university?: string,
    orgUnitId?: string,
  ) {
    const scope = await this.scopeFor(actorId, 'user:read');
    const qb = this.usersRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .orderBy('user.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    this.limitToMembers(qb, scope);
    // Narrow to one unit, e.g. the "grant a role" screen of a committee.
    if (orgUnitId) this.limitToMembers(qb, [orgUnitId], 'picked');

    if (search) {
      qb.andWhere(
        new Brackets((qb) => {
          qb.where('user.name ILIKE :search', { search: `%${search}%` })
            .orWhere('user.email ILIKE :search', { search: `%${search}%` })
            .orWhere('user.username ILIKE :search', { search: `%${search}%` });
        }),
      );
    }
    if (email) {
      qb.andWhere('user.email ILIKE :email', { email: `%${email}%` });
    }
    if (username) {
      qb.andWhere('user.username ILIKE :username', {
        username: `%${username}%`,
      });
    }
    if (roleId) {
      qb.andWhere('user.role_id = :roleId', { roleId });
    }
    if (university) {
      qb.andWhere('user.university = :university', { university });
    }

    const [users, total] = await qb.getManyAndCount();

    return {
      data: await this.withMemberships(actorId, users, scope),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(actorId: string, id: string) {
    const scope = await this.scopeFor(actorId, 'user:read');
    const user = await this.findInScope(id, scope);
    const [result] = await this.withMemberships(actorId, [user], scope);
    return result;
  }

  /** An account is shared by all units, so deleting it is a branch action. */
  async remove(actorId: string, id: string) {
    const scope = await this.scopeFor(actorId, 'user:delete');
    // A unit-level grant is not enough, even for a member of that unit.
    const user = await this.findInScope(id, scope === null ? null : []);

    if (await this.membershipsRepository.countBy({ user_id: id })) {
      throw new ConflictException(
        'This user has membership history and cannot be deleted',
      );
    }

    await this.usersRepository.remove(user);

    if (user.image_public_id) {
      await this.mediaService.deleteImage(user.image_public_id);
    }
    if (user.cv_file_key) {
      await this.storageService.deleteFile(user.cv_file_key);
    }

    return { success: true };
  }

  async downloadUserCV(actorId: string, userId: string) {
    const scope = await this.scopeFor(actorId, 'user:cv:download');
    const user = await this.findInScope(userId, scope);

    if (!user.cv_file_key) {
      throw new NotFoundException('CV not found for this user');
    }

    const file = await this.storageService.getFile(user.cv_file_key);

    return {
      fileBuffer: file.fileBuffer,
      contentType: file.contentType,
      fileName: user.name.replace(/\s+/g, '_') + '.pdf',
      userName: user.name,
      userEmail: user.email,
    };
  }

  async getApplications(actorId: string, userId: string) {
    const scope = await this.scopeFor(actorId, 'application:read');
    await this.findInScope(userId, scope);
    const all = await this.usersService.getApplications(userId);

    if (scope === null) return all;

    // Unit-level reviewers see only applications to their own vacancies.
    return {
      eventRegistrations: [],
      workshopRegistrations: [],
      vacancyApplications: all.vacancyApplications.filter(
        (a) =>
          !!a.vacancy?.org_unit_id && scope.includes(a.vacancy.org_unit_id),
      ),
    };
  }

  async updateRole(id: string, updateUserRoleDto: UpdateUserRoleDto) {
    const user = await this.usersRepository.findOne({
      where: { id },
      relations: ['role'],
    });

    if (!user) {
      throw new NotFoundException(ERROR_MESSAGES.USER_NOT_FOUND);
    }

    const role = await this.rolesService.findOne(updateUserRoleDto.roleId);

    user.role = role;
    user.role_id = role.id;

    return await this.usersRepository.save(user);
  }

  /** Scoping applies in enforce mode; off and shadow behave as before. */
  private async scopeFor(actorId: string, permission: string): Promise<Scope> {
    if (this.mode !== 'enforce') return null;

    const units = await this.access.accessibleUnitIds(actorId, permission);
    const branchId = await this.orgUnits.getBranchOrgUnitId();
    // A grant on the branch covers the account directory, including people
    // with no membership yet.
    return units.includes(branchId) ? null : units;
  }

  private limitToMembers(
    qb: SelectQueryBuilder<User>,
    units: Scope,
    key = 'scope',
  ) {
    if (units === null) return;
    if (units.length === 0) {
      qb.andWhere('1 = 0');
      return;
    }
    qb.andWhere(
      `EXISTS (SELECT 1 FROM memberships m
        WHERE m.user_id = user.id AND m.org_unit_id IN (:...${key})
        AND ${CURRENT})`,
      { [key]: units, active: MembershipStatus.ACTIVE },
    );
  }

  /** 404, not 403, so callers cannot probe which accounts exist. */
  private async findInScope(id: string, scope: Scope): Promise<User> {
    const qb = this.usersRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .where('user.id = :id', { id });
    this.limitToMembers(qb, scope);

    const user = await qb.getOne();
    if (!user) {
      throw new NotFoundException(ERROR_MESSAGES.USER_NOT_FOUND);
    }
    return user;
  }

  /** Adds each user's current memberships that the caller may see. */
  private async withMemberships(actorId: string, users: User[], scope: Scope) {
    if (users.length === 0) return [];

    const qb = this.membershipsRepository
      .createQueryBuilder('m')
      .innerJoin('m.org_unit', 'unit')
      .select([
        'm.id',
        'm.user_id',
        'm.org_unit_id',
        'm.position',
        'unit.id',
        'unit.name',
      ])
      .where('m.user_id IN (:...ids)', { ids: users.map((u) => u.id) })
      .andWhere(CURRENT, { active: MembershipStatus.ACTIVE });
    if (scope !== null && scope.length > 0) {
      qb.andWhere('m.org_unit_id IN (:...scope)', { scope });
    }

    const [memberships, grantable] = await Promise.all([
      qb.getMany(),
      this.access.accessibleUnitIds(actorId, 'role:assign'),
    ]);

    return users.map((user) => ({
      ...user,
      memberships: memberships
        .filter((m) => m.user_id === user.id)
        .map((m) => ({
          org_unit_id: m.org_unit_id,
          org_unit_name: m.org_unit.name,
          position: m.position,
          // Lets the UI show the "grant role" button.
          can_grant_role: grantable.includes(m.org_unit_id),
        })),
    }));
  }
}
