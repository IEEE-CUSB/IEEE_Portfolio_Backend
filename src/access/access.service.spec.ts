import { AccessInvalidationService } from './access-invalidation.service';
import { AccessService } from './access.service';
import { FakeCache, FakeRepository } from './test/fakes';
import { OrgUnitType } from '../org-units/entities/org-unit.entity';

const P = 'workshop:update';

let repo: FakeRepository;
let cache: FakeCache;
let access: AccessService;
let hooks: AccessInvalidationService;

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-30T12:00:00Z'));
  repo = new FakeRepository();
  cache = new FakeCache();
  access = new AccessService(repo, cache);
  hooks = new AccessInvalidationService(repo, cache);
});
afterEach(() => jest.useRealTimers());

const reach = async (user: string) =>
  (await access.accessibleUnitIds(user, P)).sort();
const addCommittee = (id: string, parentId: string) =>
  repo.units.push({ id, type: OrgUnitType.COMMITTEE, parentId });

describe('scope', () => {
  it('in scope: allows on the assigned unit', async () => {
    repo.grant('u', 'ras');
    expect(await access.can('u', P, 'ras')).toBe(true);
  });

  it('out of scope: denies a sibling, its children and the ancestor', async () => {
    repo.grant('u', 'ras', { inheritDown: true });
    for (const id of ['pes', 'pes-it', 'branch']) {
      expect(await access.can('u', P, id)).toBe(false);
    }
  });

  it('descendant: allowed only with inherit_down', async () => {
    repo.grant('with', 'ras', { inheritDown: true });
    repo.grant('without', 'ras');
    expect(await access.can('with', P, 'ras-it')).toBe(true);
    expect(await access.can('without', P, 'ras-it')).toBe(false);
  });

  it('descendant: reaches grandchildren from the branch', async () => {
    repo.grant('u', 'branch', { inheritDown: true });
    expect(await reach('u')).toEqual(repo.units.map((u) => u.id).sort());
  });

  it('several assignments give the union and nothing more', async () => {
    repo.grant('u', 'ras-it');
    repo.grant('u', 'pes-media');
    expect(await reach('u')).toEqual(['pes-media', 'ras-it']);
  });

  it('does not mix the permission of one grant with the scope of another', async () => {
    repo.grant('u', 'ras', { permissions: ['workshop:update'] });
    repo.grant('u', 'pes', { permissions: ['workshop:read'] });
    expect(await access.can('u', 'workshop:update', 'pes')).toBe(false);
  });
});

describe('default deny', () => {
  it('denies a user with no assignments', async () => {
    expect(await access.can('nobody', P, 'ras')).toBe(false);
    expect(await reach('nobody')).toEqual([]);
  });

  it('denies a missing permission and an unknown unit', async () => {
    repo.grant('u', 'branch', { inheritDown: true });
    expect(await access.can('u', 'workshop:delete', 'ras')).toBe(false);
    expect(await access.can('u', P, 'no-such-unit')).toBe(false);
  });
});

describe('time window', () => {
  it('expired assignment grants nothing', async () => {
    repo.grant('u', 'ras', { endsAt: new Date('2026-11-29T00:00:00Z') });
    expect(await access.can('u', P, 'ras')).toBe(false);
    expect(await access.hasPermissionAnywhere('u', P)).toBe(false);
  });

  it('ends_at equal to now is already expired', async () => {
    repo.grant('u', 'ras', { endsAt: new Date('2026-11-30T12:00:00Z') });
    expect(await access.can('u', P, 'ras')).toBe(false);
  });

  it('starts and expires correctly while cached', async () => {
    repo.grant('u', 'ras', {
      startsAt: new Date('2026-11-30T12:01:00Z'),
      endsAt: new Date('2026-11-30T12:02:00Z'),
    });
    expect(await access.can('u', P, 'ras')).toBe(false);
    jest.advanceTimersByTime(60_000);
    expect(await access.can('u', P, 'ras')).toBe(true);
    jest.advanceTimersByTime(60_000);
    expect(await access.can('u', P, 'ras')).toBe(false);
    expect(repo.loads).toBe(1);
  });
});

describe('several chosen committees', () => {
  it('one assignment per committee reaches only those committees', async () => {
    repo.grant('mgr', 'ras-it');
    repo.grant('mgr', 'ras-branding');
    expect(await reach('mgr')).toEqual(['ras-branding', 'ras-it']);
  });

  it('read-up helper sees a permission held on any unit', async () => {
    repo.grant('u', 'ras-it');
    expect(await access.hasPermissionAnywhere('u', P)).toBe(true);
    expect(await access.can('u', P, 'branch')).toBe(false);
  });
});

describe('cache', () => {
  it('serves repeat calls from the cache', async () => {
    repo.grant('u', 'ras');
    await access.can('u', P, 'ras');
    await access.can('u', P, 'pes');
    expect(repo.loads).toBe(1);
  });

  it('assignment change: revoke applies on the next request', async () => {
    repo.grant('u', 'ras');
    expect(await access.can('u', P, 'ras')).toBe(true);
    repo.assignments = [];
    await hooks.onAssignmentChanged('u');
    expect(await access.can('u', P, 'ras')).toBe(false);
  });

  it('assignment change: a new grant applies on the next request', async () => {
    expect(await access.can('u', P, 'ras')).toBe(false);
    repo.grant('u', 'ras');
    await hooks.onAssignmentChanged('u');
    expect(await access.can('u', P, 'ras')).toBe(true);
  });

  it('role permission change and role deletion invalidate holders', async () => {
    const row = repo.grant('u', 'ras');
    await reach('u');
    row.permissions = [];
    await hooks.onRolePermissionsChanged('role-1');
    expect(await reach('u')).toEqual([]);

    row.permissions = [P];
    await hooks.onRolePermissionsChanged('role-1');
    await reach('u');
    const afterCommit = await hooks.prepareRoleDeletion('role-1');
    repo.assignments = [];
    await afterCommit();
    expect(await reach('u')).toEqual([]);
  });

  it('new committee is auto-covered for ancestors with inherit_down', async () => {
    repo.grant('rasAdmin', 'ras', { inheritDown: true });
    repo.grant('superAdmin', 'branch', { inheritDown: true });
    repo.grant('pesAdmin', 'pes', { inheritDown: true });
    for (const user of ['rasAdmin', 'superAdmin', 'pesAdmin'])
      await reach(user);
    addCommittee('ras-new', 'ras');
    await hooks.onCommitteeCreated('ras');
    expect(await access.can('rasAdmin', P, 'ras-new')).toBe(true);
    expect(await access.can('superAdmin', P, 'ras-new')).toBe(true);
    expect(await access.can('pesAdmin', P, 'ras-new')).toBe(false);
  });

  it('committee deleted drops it from cached scopes', async () => {
    repo.grant('rasAdmin', 'ras', { inheritDown: true });
    await reach('rasAdmin');
    repo.units = repo.units.filter((u) => u.id !== 'ras-it');
    await hooks.onCommitteeDeleted('ras');
    expect(await access.can('rasAdmin', P, 'ras-it')).toBe(false);
  });

  it('manager assignment change makes the next request reload', async () => {
    await reach('mgr');
    await hooks.onManagerAssignmentChanged('mgr');
    await reach('mgr');
    expect(repo.loads).toBe(2);
  });

  it('an invalidation during a load cannot leave stale data cached', async () => {
    repo.grant('u', 'ras');
    const original = repo.loadAssignments.bind(repo);
    jest.spyOn(repo, 'loadAssignments').mockImplementationOnce(async (id) => {
      const stale = await original(id);
      repo.assignments = []; // revoke commits after our read
      await hooks.onAssignmentChanged(id);
      return stale;
    });
    await access.can('u', P, 'ras'); // in flight: may still see the old rows
    expect(await access.can('u', P, 'ras')).toBe(false);
  });

  it('losing the version key does not revive an old entry', async () => {
    repo.grant('u', 'ras');
    await access.can('u', P, 'ras');
    repo.assignments = [];
    cache.store.delete('access:ver:u'); // eviction
    expect(await access.can('u', P, 'ras')).toBe(false);
  });

  it('Redis down: answers from the database', async () => {
    repo.grant('u', 'ras');
    jest.spyOn(cache, 'get').mockRejectedValue(new Error('down'));
    expect(await access.can('u', P, 'ras')).toBe(true);
    expect(await access.can('u', P, 'pes')).toBe(false);
  });

  it('a failed invalidation is reported to the caller', async () => {
    jest.spyOn(cache, 'set').mockRejectedValue(new Error('down'));
    await expect(hooks.onAssignmentChanged('u')).rejects.toThrow('down');
  });
});

describe('permissionsByUnit (GET /auth/me/access)', () => {
  const byUnit = async (user: string) =>
    Object.fromEntries(
      (await access.permissionsByUnit(user)).map((u) => [
        u.unitId,
        u.permissions,
      ]),
    );

  it('returns [] for a user with no assignments', async () => {
    expect(await access.permissionsByUnit('nobody')).toEqual([]);
  });

  it('expands inherit_down to the society and its committees only', async () => {
    repo.grant('u', 'ras', { inheritDown: true, permissions: ['event:read'] });
    expect(await byUnit('u')).toEqual({
      ras: ['event:read'],
      'ras-it': ['event:read'],
      'ras-branding': ['event:read'],
    });
  });

  it('a branch assignment with inherit_down does not reach societies', async () => {
    repo.grant('u', 'branch', { inheritDown: true });
    expect(Object.keys(await byUnit('u')).sort()).toEqual([
      'branch',
      'branch-it',
    ]);
  });

  it('merges several roles on the same unit, sorted and without duplicates', async () => {
    repo.grant('u', 'ras', { permissions: ['event:update', 'event:read'] });
    repo.grant('u', 'ras', { permissions: ['event:read', 'award:read'] });
    expect(await byUnit('u')).toEqual({
      ras: ['award:read', 'event:read', 'event:update'],
    });
  });

  it('keeps grants on different units apart', async () => {
    repo.grant('u', 'ras', { permissions: ['workshop:update'] });
    repo.grant('u', 'pes', { permissions: ['workshop:read'] });
    expect(await byUnit('u')).toEqual({
      ras: ['workshop:update'],
      pes: ['workshop:read'],
    });
  });

  it('leaves out expired and not-yet-started assignments', async () => {
    repo.grant('u', 'ras', { endsAt: new Date('2026-11-01T00:00:00Z') });
    repo.grant('u', 'pes', { startsAt: new Date('2027-01-01T00:00:00Z') });
    repo.grant('u', 'pes-it');
    expect(Object.keys(await byUnit('u'))).toEqual(['pes-it']);
  });

  it('leaves out units where the role has no permissions', async () => {
    repo.grant('u', 'ras', { permissions: [] });
    expect(await access.permissionsByUnit('u')).toEqual([]);
  });

  it('returns unit details, ordered branch, society, committee', async () => {
    repo.units.find((u) => u.id === 'ras')!.name = 'RAS';
    repo.grant('u', 'ras-it');
    repo.grant('u', 'ras');
    repo.grant('u', 'branch');
    const result = await access.permissionsByUnit('u');
    expect(result.map((u) => u.unitId)).toEqual(['branch', 'ras', 'ras-it']);
    expect(result[1]).toEqual({
      unitId: 'ras',
      name: 'RAS',
      type: OrgUnitType.SOCIETY,
      parentId: 'branch',
      permissions: [P],
    });
    expect(result[2].name).toBeNull();
  });

  it('matches can() for every unit and permission', async () => {
    repo.grant('u', 'ras', { inheritDown: true, permissions: ['event:read'] });
    repo.grant('u', 'pes-it', { permissions: [P, 'event:read'] });
    repo.grant('u', 'branch', {
      permissions: ['award:read'],
      endsAt: new Date('2026-01-02T00:00:00Z'),
    });
    const map = await byUnit('u');
    for (const unit of repo.units) {
      for (const permission of [P, 'event:read', 'award:read']) {
        expect((map[unit.id] ?? []).includes(permission)).toBe(
          await access.can('u', permission, unit.id),
        );
      }
    }
  });

  it('reflects a revoke on the next call', async () => {
    repo.grant('u', 'ras');
    expect(await access.permissionsByUnit('u')).toHaveLength(1);
    repo.assignments = [];
    await hooks.onAssignmentChanged('u');
    expect(await access.permissionsByUnit('u')).toEqual([]);
  });
});
