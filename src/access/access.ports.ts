import { AssignmentRecord, UnitNode } from './access.types';

export const ACCESS_REPOSITORY = Symbol('ACCESS_REPOSITORY');
export const ACCESS_CACHE = Symbol('ACCESS_CACHE');

export interface AccessRepository {
  loadAssignments(userId: string): Promise<AssignmentRecord[]>;
  loadUnits(): Promise<UnitNode[]>;
  findUserIdsByRole(roleId: string): Promise<string[]>;
  /** Users with an inherit_down assignment on any of these units. */
  findUserIdsInheritingFrom(unitIds: string[]): Promise<string[]>;
}

export interface AccessCache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  setIfAbsent(key: string, value: string, ttlSeconds: number): Promise<void>;
}
