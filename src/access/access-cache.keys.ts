export const versionKey = (userId: string) => `access:ver:${userId}`;
export const grantsKey = (userId: string, version: string) =>
  `access:grants:${userId}:${version}`;

/** Safety net only (spec 10.5). Correctness comes from invalidation. */
export const GRANTS_TTL_SECONDS = 300;
/** Must outlive the grants entry. */
export const VERSION_TTL_SECONDS = 24 * 60 * 60;
