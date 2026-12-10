import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  GRANTS_TTL_SECONDS,
  VERSION_TTL_SECONDS,
  grantsKey,
  versionKey,
} from './access-cache.keys';
import { ACCESS_CACHE, ACCESS_REPOSITORY } from './access.ports';
import type { AccessCache, AccessRepository } from './access.ports';
import { ResolvedGrant } from './access.types';
import {
  indexUnits,
  isActive,
  resolveGrants,
  selfAndAncestorIds,
} from './coverage';

@Injectable()
export class AccessService {
  private readonly logger = new Logger(AccessService.name);

  constructor(
    @Inject(ACCESS_REPOSITORY) private readonly repo: AccessRepository,
    @Inject(ACCESS_CACHE) private readonly cache: AccessCache,
  ) {}

  /** Default deny: true only if an active grant gives this permission on this unit. */
  // checks the user's available units against the needed unit
  async can(
    userId: string,
    permission: string,
    unitId: string,
  ): Promise<boolean> {
    return (await this.accessibleUnitIds(userId, permission)).includes(unitId);
  }

  /**
   * Every unit where can() is true. List queries filter on this.
   * An empty array means "return no rows", never "skip the filter".
   * This returns every grant that has this particular permission, and what units did that grant cover
   */
  // takes permission and user, returns all units available for that permission
  async accessibleUnitIds(
    userId: string,
    permission: string,
  ): Promise<string[]> {
    const grants = await this.activeGrants(userId, permission);
    return [...new Set(grants.flatMap((g) => g.unitIds))];
  }

  /**
   * For the read-up rule (spec 7.1, 7.4) in S1-10 only.
   * It says nothing about any particular unit, so never use it to allow a write.
   */
  async hasPermissionAnywhere(
    userId: string,
    permission: string,
  ): Promise<boolean> {
    return (await this.activeGrants(userId, permission)).length > 0;
  }

  // returns all active grants that include a particular permission
  private async activeGrants(userId: string, permission: string) {
    const grants = await this.grantsFor(userId);
    // Time is checked on every read, so a cached grant cannot outlive ends_at.
    const now = Date.now();
    return grants.filter(
      (g) => isActive(g, now) && g.permissions.includes(permission),
    );
  }

  /**
   * Returns all grants for a specific user
   */
  private async grantsFor(userId: string): Promise<ResolvedGrant[]> {
    // Read the version BEFORE the database. If an invalidation lands while we
    // are loading, our result is written under the old version and never read.
    let key: string | null = null;
    try {
      // access:grants:user-123:abc-456
      key = grantsKey(userId, await this.currentVersion(userId));
      const hit = await this.cache.get(key);
      if (hit !== null) return JSON.parse(hit) as ResolvedGrant[];
    } catch (error) {
      this.logger.warn(
        `Cache read failed, using the database: ${String(error)}`,
      );
    }

    const [assignments, units] = await Promise.all([
      this.repo.loadAssignments(userId),
      this.repo.loadUnits(),
    ]);
    const grants = resolveGrants(assignments, units);

    if (key !== null) {
      try {
        await this.cache.set(key, JSON.stringify(grants), GRANTS_TTL_SECONDS);
      } catch (error) {
        this.logger.warn(`Cache write failed: ${String(error)}`);
      }
    }
    return grants;
  }

  private async currentVersion(userId: string): Promise<string> {
    const existing = await this.cache.get(versionKey(userId));
    if (existing !== null) return existing;
    // Random rather than a counter: if Redis evicts this key, a counter would
    // restart at 0 and could bring an old entry back to life.
    await this.cache.setIfAbsent(
      versionKey(userId),
      randomUUID(),
      VERSION_TTL_SECONDS,
    );
    const created = await this.cache.get(versionKey(userId));
    if (created === null) throw new Error('could not create cache version');
    return created;
  }

  /**
   * Read-up scope: accessible units PLUS all their ancestors. READ ONLY — never use for writes.
   * Reuses accessibleUnitIds so grant/time-window/inheritDown rules live in exactly one place.
   */
  async readableUnitIds(userId: string, permission: string): Promise<string[]> {
    const accessible = await this.accessibleUnitIds(userId, permission);
    if (accessible.length === 0) return [];
    const idx = indexUnits(await this.repo.loadUnits());
    return [
      ...new Set(accessible.flatMap((id) => selfAndAncestorIds(id, idx))),
    ];
  }
}
