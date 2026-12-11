import { FakeRepository } from './fakes';
export const READ = 'workshop:read';
export const UPDATE = 'workshop:update';
export const DELETE = 'workshop:delete';

export const ROLE_PERMISSIONS = {
  webmaster: [READ, UPDATE, DELETE],
  societyAdmin: [READ, UPDATE],
  committeeHead: [READ, UPDATE],
  member: [READ],
} as const;

export function seedUsers(repo: FakeRepository) {
  repo.grant('webmaster', 'branch', {
    inheritDown: true,
    permissions: [...ROLE_PERMISSIONS.webmaster],
  });
  repo.grant('ras-admin', 'ras', {
    inheritDown: true,
    permissions: [...ROLE_PERMISSIONS.societyAdmin],
  });
  repo.grant('pes-admin', 'pes', {
    inheritDown: true,
    permissions: [...ROLE_PERMISSIONS.societyAdmin],
  });
  repo.grant('ras-it-head', 'ras-it', {
    permissions: [...ROLE_PERMISSIONS.committeeHead],
  });
  repo.grant('pes-branding-head', 'pes-branding', {
    permissions: [...ROLE_PERMISSIONS.committeeHead],
  });
  repo.grant('ras-it-member', 'ras-it', {
    permissions: [...ROLE_PERMISSIONS.member],
  });
}