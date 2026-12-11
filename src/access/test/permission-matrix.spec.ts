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

const MATRIX: Array<[string, string, string, boolean]> = [
  // webmaster: everywhere
  ['webmaster', UPDATE, 'branch', true],
  ['webmaster', DELETE, 'pes-branding', false],
  // society admin: own society and its committees only
  ['ras-admin', UPDATE, 'ras', true],
  ['ras-admin', UPDATE, 'ras-branding', true],
  ['ras-admin', UPDATE, 'pes-it', false],
  ['ras-admin', UPDATE, 'branch', false],
  ['ras-admin', DELETE, 'ras-it', false],
  // committee head: own committee only
  ['ras-it-head', UPDATE, 'ras-it', true],
  ['ras-it-head', UPDATE, 'ras-branding', false],
  ['pes-branding-head', UPDATE, 'pes-branding', true],
  ['pes-branding-head', UPDATE, 'ras-it', false],
  // member: read yes, write no
  ['ras-it-member', READ, 'ras-it', true],
  ['ras-it-member', UPDATE, 'ras-it', false],
  // unknown user: default deny
  ['nobody', READ, 'ras-it', false],
];

describe('permission matrix', () => {
  it.each(MATRIX)('%s | %s | %s => %s', async (user, permission, unit, expected) => {
    expect(await access.can(user, permission, unit)).toBe(expected);
  });
});