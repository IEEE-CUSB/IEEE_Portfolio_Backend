import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AccessInvalidationService } from 'src/access/access-invalidation.service';
import { AccessService } from 'src/access/access.service';
import { AssignmentRecord } from 'src/access/access.types';
import { covers, indexUnits } from 'src/access/coverage';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { GrantRoleDto } from 'src/roles/dto/grant-role.dto';
import { AuditAction } from 'src/roles/entities/audit-log.entity';
import { RoleAssignment } from 'src/roles/entities/role-assignment.entity';
import { RoleAssignmentsRepository } from './role-assignments.repository';

interface Missing {
  permission: string;
  unitIds: string[];
}

@Injectable()
export class RoleAssignmentsService {
  private readonly logger = new Logger(RoleAssignmentsService.name);

  constructor(
    private readonly access: AccessService,
    private readonly invalidation: AccessInvalidationService,
    private readonly repo: RoleAssignmentsRepository,
  ) {}

  /** Give a role to a user on a unit. Rejects (and logs) any escalation. */
  async grant(actorId: string, dto: GrantRoleDto): Promise<RoleAssignment> {
    const inheritDown = dto.inheritDown ?? false;
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : new Date();
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    if (endsAt && endsAt <= startsAt) {
      throw new BadRequestException('endsAt must be after startsAt');
    }

    const [role, unit, target] = await Promise.all([
      this.repo.findRoleWithPermissions(dto.roleId),
      this.repo.findUnitById(dto.orgUnitId),
      this.repo.findUserById(dto.userId),
    ]);
    if (!role) throw new NotFoundException(ERROR_MESSAGES.ROLE_NOT_FOUND);
    if (!unit) throw new NotFoundException('Org unit not found');
    if (!target) throw new NotFoundException(ERROR_MESSAGES.USER_NOT_FOUND);

    // No escalation: the actor must hold role:assign AND every permission of
    // the role, on every unit the new assignment would cover.
    const covered = await this.coveredUnitIds(unit.id, inheritDown);
    const needed = ['role:assign', ...role.permissions.map((p) => p.key)];
    const missing = await this.findMissing(actorId, needed, covered);
    if (missing.length > 0) {
      await this.reject(actorId, AuditAction.GRANT, missing, {
        targetUserId: target.id,
        roleId: role.id,
        orgUnitId: unit.id,
      });
    }

    const saved = await this.repo.grantWithAudit(
      {
        user_id: target.id,
        role_id: role.id,
        org_unit_id: unit.id,
        inherit_down: inheritDown,
        starts_at: startsAt,
        ends_at: endsAt,
        granted_by: actorId,
      },
      (assignment) => ({
        action: AuditAction.GRANT,
        actor_id: actorId,
        target_user_id: target.id,
        role_id: role.id,
        org_unit_id: unit.id,
        assignment_id: assignment.id,
        details: { roleName: role.name, inheritDown, startsAt, endsAt },
      }),
    );

    await this.refreshAccess(target.id);
    return saved;
  }

  /** Remove an assignment. Same no-escalation rule, using role:revoke. */
  async revoke(actorId: string, assignmentId: string): Promise<void> {
    const assignment = await this.repo.findAssignmentWithRole(assignmentId);
    if (!assignment) throw new NotFoundException('Role assignment not found');

    const covered = await this.coveredUnitIds(
      assignment.org_unit_id,
      assignment.inherit_down,
    );
    const needed = [
      'role:revoke',
      ...assignment.role.permissions.map((p) => p.key),
    ];
    const missing = await this.findMissing(actorId, needed, covered);
    if (missing.length > 0) {
      await this.reject(actorId, AuditAction.REVOKE, missing, {
        targetUserId: assignment.user_id,
        roleId: assignment.role_id,
        orgUnitId: assignment.org_unit_id,
        assignmentId: assignment.id,
      });
    }

    // The row is deleted; the audit row keeps the full history.
    await this.repo.revokeWithAudit(assignment.id, {
      action: AuditAction.REVOKE,
      actor_id: actorId,
      target_user_id: assignment.user_id,
      role_id: assignment.role_id,
      org_unit_id: assignment.org_unit_id,
      assignment_id: assignment.id,
      details: {
        roleName: assignment.role.name,
        inheritDown: assignment.inherit_down,
        startsAt: assignment.starts_at,
        endsAt: assignment.ends_at,
      },
    });

    await this.refreshAccess(assignment.user_id);
  }

  /** The unit itself, plus every unit below it when inheritDown is on. */
  private async coveredUnitIds(
    unitId: string,
    inheritDown: boolean,
  ): Promise<string[]> {
    if (!inheritDown) return [unitId];

    const nodes = await this.repo.findAllUnitNodes();
    const index = indexUnits(nodes);
    const probe: AssignmentRecord = {
      id: 'probe',
      orgUnitId: unitId,
      inheritDown: true,
      startsAt: new Date(),
      endsAt: null,
      permissions: [],
    };
    return nodes.filter((n) => covers(probe, n, index)).map((n) => n.id);
  }

  /** For each permission, the units where the actor does NOT hold it. */
  private async findMissing(
    actorId: string,
    permissions: string[],
    unitIds: string[],
  ): Promise<Missing[]> {
    const results = await Promise.all(
      [...new Set(permissions)].map(async (permission) => {
        const reach = new Set(
          await this.access.accessibleUnitIds(actorId, permission),
        );
        return {
          permission,
          unitIds: unitIds.filter((id) => !reach.has(id)),
        };
      }),
    );
    return results.filter((r) => r.unitIds.length > 0);
  }

  /** Log the attempt, write it to audit_log, then answer 403. */
  private async reject(
    actorId: string,
    attempted: AuditAction.GRANT | AuditAction.REVOKE,
    missing: Missing[],
    ctx: {
      targetUserId: string;
      roleId: string;
      orgUnitId: string;
      assignmentId?: string;
    },
  ): Promise<never> {
    const details = {
      attempted,
      missingPermissions: missing.map((m) => m.permission),
    };
    this.logger.warn(
      JSON.stringify({
        event: 'rbac.escalation.denied',
        actorId,
        ...ctx,
        ...details,
      }),
    );

    // Saved outside any transaction, so the record stays even though we throw.
    await this.repo.saveAudit({
      action: AuditAction.ESCALATION_DENIED,
      actor_id: actorId,
      target_user_id: ctx.targetUserId,
      role_id: ctx.roleId,
      org_unit_id: ctx.orgUnitId,
      assignment_id: ctx.assignmentId ?? null,
      details,
    });
    throw new ForbiddenException(ERROR_MESSAGES.FORBIDDEN_ACTION);
  }

  /** After the commit. A failure here must not hide that the change happened. */
  private async refreshAccess(userId: string): Promise<void> {
    try {
      await this.invalidation.onAssignmentChanged(userId);
    } catch (error) {
      this.logger.error(
        `Access cache not refreshed for ${userId}; may be stale up to 300s: ${String(error)}`,
      );
    }
  }
}
