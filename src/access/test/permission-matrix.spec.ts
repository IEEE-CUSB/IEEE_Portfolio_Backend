import { AccessService } from '../access.service';
import { FakeCache, FakeRepository } from './fakes';
import { DELETE, READ, UPDATE, seedUsers } from './fixtures';

let access: AccessService;

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-30T12:00:00Z'));
  const repo = new FakeRepository();
  seedUsers(repo);
  access = new AccessService(repo, new FakeCache());
});
afterEach(() => jest.useRealTimers());

/**
 * Skeleton: [user, permission, unit, expected].
 * Add one row per case you want to protect. Grow it later, do not restructure it.
 */
const MATRIX: Array<[string, string, string, boolean]> = [
  // branch-level assignment: reaches the branch and branch-level committees only.
  // It does NOT inherit into societies or their committees (coverage.ts, canInheritFromParent).
  ['webmaster', UPDATE, 'branch', true],
  ['webmaster', UPDATE, 'branch-it', true],
  ['webmaster', UPDATE, 'ras', false],
  ['webmaster', DELETE, 'pes-branding', false],
  // society admin: own society and its committees only
  ['ras-admin', UPDATE, 'ras', true],
  ['ras-admin', UPDATE, 'ras-branding', true],
  ['ras-admin', UPDATE, 'pes-it', false],
  ['ras-admin', UPDATE, 'branch', false],
  ['ras-admin', DELETE, 'ras-it', false],
  // society admin PES: mirror of RAS
  ['pes-admin', UPDATE, 'pes-it', true],
  ['pes-admin', UPDATE, 'pes-branding', true],
  ['pes-admin', UPDATE, 'ras-it', false],
  // committee head: own committee only
  ['ras-it-head', UPDATE, 'ras-it', true],
  ['ras-it-head', UPDATE, 'ras-branding', false],
  ['pes-branding-head', UPDATE, 'pes-branding', true],
  ['pes-branding-head', UPDATE, 'ras-it', false],
  // member: read yes, write no
  ['ras-it-member', READ, 'ras-it', true],
  ['ras-it-member', UPDATE, 'ras-it', false],
  ['pes-branding-member', READ, 'pes-branding', true],
  ['pes-branding-member', UPDATE, 'pes-branding', false],
  ['pes-branding-member', READ, 'ras-it', false],
  // unknown user: default deny
  ['nobody', READ, 'ras-it', false],
];

describe('permission matrix', () => {
  it.each(MATRIX)('%s | %s | %s => %s', async (user, permission, unit, expected) => {
    expect(await access.can(user, permission, unit)).toBe(expected);
  });
});