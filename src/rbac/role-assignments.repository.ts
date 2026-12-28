import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { UnitNode } from 'src/access/access.types';
import { OrgUnit } from 'src/org-units/entities/org-unit.entity';
import { AuditLog } from 'src/roles/entities/audit-log.entity';
import { RoleAssignment } from 'src/roles/entities/role-assignment.entity';
import { Role } from 'src/roles/entities/role.entity';
import { User } from 'src/users/entities/user.entity';

@Injectable()
export class RoleAssignmentsRepository {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(RoleAssignment)
    private readonly assignments: Repository<RoleAssignment>,
    @InjectRepository(OrgUnit) private readonly units: Repository<OrgUnit>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(AuditLog) private readonly audits: Repository<AuditLog>,
  ) {}

  findRoleWithPermissions(id: string): Promise<Role | null> {
    return this.roles.findOne({
      where: { id },
      relations: { permissions: true },
    });
  }

  findUnitById(id: string): Promise<OrgUnit | null> {
    return this.units.findOne({ where: { id } });
  }

  findUserById(id: string): Promise<User | null> {
    return this.users.findOne({ where: { id } });
  }

  findAssignmentWithRole(id: string): Promise<RoleAssignment | null> {
    return this.assignments.findOne({
      where: { id },
      relations: { role: { permissions: true } },
    });
  }

  async findAllUnitNodes(): Promise<UnitNode[]> {
    const rows = await this.units.find();
    return rows.map((u) => ({ id: u.id, type: u.type, parentId: u.parent_id }));
  }

  /** Saves the assignment and its audit row together, or neither. */
  grantWithAudit(
    data: Partial<RoleAssignment>,
    buildAudit: (assignment: RoleAssignment) => Partial<AuditLog>,
  ): Promise<RoleAssignment> {
    return this.dataSource.transaction(async (manager) => {
      const assignment = await manager.save(
        RoleAssignment,
        manager.create(RoleAssignment, data),
      );
      await manager.save(
        AuditLog,
        manager.create(AuditLog, buildAudit(assignment)),
      );
      return assignment;
    });
  }

  /** Deletes the assignment and writes its audit row, or neither. */
  revokeWithAudit(
    assignmentId: string,
    audit: Partial<AuditLog>,
  ): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      await manager.delete(RoleAssignment, { id: assignmentId });
      await manager.save(AuditLog, manager.create(AuditLog, audit));
    });
  }

  /** Standalone save for rejected attempts (no transaction on purpose). */
  async saveAudit(data: Partial<AuditLog>): Promise<void> {
    await this.audits.save(this.audits.create(data));
  }
}
