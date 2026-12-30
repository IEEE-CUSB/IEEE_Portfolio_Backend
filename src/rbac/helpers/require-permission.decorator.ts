import { SetMetadata, applyDecorators } from '@nestjs/common';

export const REQUIRE_PERMISSION_KEY = 'rbac:require-permission';
export const SKIP_PERMISSION_CHECK_KEY = 'rbac:skip-permission-check';

/**
 * Declares the permission required by a route.
 *
 * PermissionGuard uses this metadata to ensure that every protected
 * route explicitly declares its required permission.
 *
 * Actual permission and organizational scope checks are performed
 * by the service using RbacService.assertCan() against the resource's
 * actual org_unit_id.
 */
export interface PermissionMetadata {
  permission: string;
}

export const RequirePermission = (permission: string) =>
  SetMetadata<string, PermissionMetadata>(REQUIRE_PERMISSION_KEY, {
    permission,
  });

/**
 * Explicitly opts a route out of RBAC enforcement.
 * Use only for routes intentionally outside the permission system.
 * Kept explicit and searchable for auditing.
 */
export const SkipPermissionCheck = () =>
  applyDecorators(SetMetadata(SKIP_PERMISSION_CHECK_KEY, true));
