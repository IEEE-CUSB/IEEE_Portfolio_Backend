import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { VERSION_TTL_SECONDS, versionKey } from './access-cache.keys';
import { ACCESS_CACHE, ACCESS_REPOSITORY } from './access.ports';
import type { AccessCache, AccessRepository } from './access.ports';
import { indexUnits, selfAndAncestorIds } from './coverage';

/** Call after the database transaction commits. */
export type AfterCommit = () => Promise<void>;

/**
 * Every method must run AFTER the write has committed. Invalidating earlier lets
 * a concurrent request re-cache the old rows under the new version.
 * Errors are thrown on purpose: a failed invalidation must not be silent.
 */
@Injectable()
export class AccessInvalidationService {
  constructor(
    @Inject(ACCESS_REPOSITORY) private readonly repo: AccessRepository,
    @Inject(ACCESS_CACHE) private readonly cache: AccessCache,
  ) {}

  /** Assignment created, updated or revoked. Pass both users if user_id changed. */
  async onAssignmentChanged(...userIds: string[]): Promise<void> {
    await this.invalidate(userIds);
  }

  async onRolePermissionsChanged(roleId: string): Promise<void> {
    await this.invalidate(await this.repo.findUserIdsByRole(roleId));
  }

  /** Call before deleting the role, because the delete may remove assignment rows. */
  async prepareRoleDeletion(roleId: string): Promise<AfterCommit> {
    const userIds = await this.repo.findUserIdsByRole(roleId);
    return () => this.invalidate(userIds);
  }

  /** A row in manager_committee_assignments was created or revoked (spec 10.5). */
  async onManagerAssignmentChanged(managerUserId: string): Promise<void> {
    await this.invalidate([managerUserId]);
  }

  /** Anyone inheriting from an ancestor (e.g. the Society Admin) is affected. */
  async onCommitteeCreated(parentUnitId: string): Promise<void> {
    await this.invalidateInheritors(parentUnitId);
  }

  async onCommitteeDeleted(parentUnitId: string): Promise<void> {
    await this.invalidateInheritors(parentUnitId);
  }

  private async invalidateInheritors(parentUnitId: string): Promise<void> {
    const units = indexUnits(await this.repo.loadUnits());
    const ancestors = selfAndAncestorIds(parentUnitId, units);
    await this.invalidate(await this.repo.findUserIdsInheritingFrom(ancestors));
  }

  private async invalidate(userIds: string[]): Promise<void> {
    await Promise.all(
      [...new Set(userIds)].map((id) =>
        this.cache.set(versionKey(id), randomUUID(), VERSION_TTL_SECONDS),
      ),
    );
  }
}
