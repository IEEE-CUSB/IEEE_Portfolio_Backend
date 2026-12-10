// Single source of truth for the legacy "is admin" rule. AdminMiddleware must call this
// (behaviour unchanged) and the shadow comparison reuses it, so the two can never drift.
// export enum RoleName {
//   SUPER_ADMIN = 'Super Admin',
//   ADMIN = 'Admin',
// }
import { RoleName } from 'src/roles/entities/role.entity';

export interface UserWithRole {
  id: string;
  role?: { name?: string } | null;
}

export const isAdminUser = (user?: UserWithRole | null): boolean =>
  !!user &&
  (user.role?.name === RoleName.SUPER_ADMIN ||
    user.role?.name === RoleName.ADMIN);
