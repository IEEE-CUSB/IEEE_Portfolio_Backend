import { FakeRepository } from './fakes';

/**
 * PLACEHOLDER permission names. Replace with the real ones from the spec (SCRUM-7)
 * once the permissions table exists (S1-6).
 */
export const READ = 'workshop:read';
export const UPDATE = 'workshop:update';
export const DELETE = 'workshop:delete';

/** One entry per role: what permissions that role carries. */
export const ROLE_PERMISSIONS = {
  webmaster: [READ, UPDATE, DELETE],
  societyAdmin: [READ, UPDATE],
  committeeHead: [READ, UPDATE],
  member: [READ],
} as const;

/**
 * Sample users. The id says who they are, so a failing test reads clearly.
 * Tree (see fakes.ts): branch > ras, pes > ras-it, ras-branding, pes-it, pes-branding
 */
export function seedUsers(repo: FakeRepository) {
  // Webmaster: whole branch, inherited down to every society and committee.
  repo.grant('webmaster', 'branch', {
    inheritDown: true,
    permissions: [...ROLE_PERMISSIONS.webmaster],
  });
  // Society admins: their own society and everything under it.
  repo.grant('ras-admin', 'ras', {
    inheritDown: true,
    permissions: [...ROLE_PERMISSIONS.societyAdmin],
  });
  repo.grant('pes-admin', 'pes', {
    inheritDown: true,
    permissions: [...ROLE_PERMISSIONS.societyAdmin],
  });
  // Committee heads: only their own committee.
  repo.grant('ras-it-head', 'ras-it', {
    permissions: [...ROLE_PERMISSIONS.committeeHead],
  });
  repo.grant('pes-branding-head', 'pes-branding', {
    permissions: [...ROLE_PERMISSIONS.committeeHead],
  });
  // Member: read only, one committee.
  repo.grant('ras-it-member', 'ras-it', {
    permissions: [...ROLE_PERMISSIONS.member],
  });
  repo.grant('pes-branding-member', 'pes-branding', {
    permissions: [...ROLE_PERMISSIONS.member],
  });
}