import { SetMetadata, applyDecorators } from '@nestjs/common';

export const REQUIRE_PERMISSION_KEY = 'rbac:require-permission';
export const SKIP_PERMISSION_CHECK_KEY = 'rbac:skip-permission-check';

export interface RequirePermissionOptions {
  /** 'write' (default) needs a concrete unit;
   * 'read' = permission anywheres, rows narrowed by the scope helper. */
  access?: 'read' | 'write';

  /** Extracts the target org-unit id from the request (params/body/query). Required for 'write'. */
  unit?: (req: any) => string | undefined;
}

export interface PermissionMetadata extends RequirePermissionOptions {
  permission: string;
}

/** Declares the permission ("resource:action") a route needs. Routes without it are denied by PermissionGuard. */
export const RequirePermission = (
  permission: string,
  options: RequirePermissionOptions = {},
) =>
  SetMetadata<string, PermissionMetadata>(REQUIRE_PERMISSION_KEY, {
    access: 'write',
    ...options,
    permission,
  });

/** Explicit opt-out for routes that are intentionally outside RBAC (e.g. public). Greppable on purpose. */
export const SkipPermissionCheck = () =>
  applyDecorators(SetMetadata(SKIP_PERMISSION_CHECK_KEY, true));
