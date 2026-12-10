export type RbacMode = 'off' | 'shadow' | 'enforce';
export const RBAC_MODE = Symbol('RBAC_MODE');

/** Unknown/missing values fall back to 'shadow': never enforce by accident, never silently disable observation. */
export function resolveRbacMode(
  raw: string | undefined = process.env.RBAC_MODE,
): RbacMode {
  return raw === 'off' || raw === 'enforce' || raw === 'shadow'
    ? raw
    : 'shadow';
}
