# Access core (S1-8)

## Wiring
    AccessModule.register({ redisToken: YOUR_IOREDIS_TOKEN, imports: [YourRedisModule] })
Needs a TypeORM `DataSource` and an ioredis client. If the app uses another Redis
client, write another `AccessCache` adapter (3 methods).

## For S1-9 (guard) and S1-10 (list filter)
    await access.can(userId, 'workshop:update', ownerUnitId)
    await access.accessibleUnitIds(userId, 'workshop:read')  // [] means NO rows
    await access.hasPermissionAnywhere(userId, 'workshop:read')  // read-up only

## Where to call the hooks (always AFTER the transaction commits)
| Write | Call |
| --- | --- |
| assignment create / update / revoke | onAssignmentChanged(userId) |
| role permissions edited | onRolePermissionsChanged(roleId) |
| role deleted | prepareRoleDeletion(roleId) before, run the result after |
| committee created | onCommitteeCreated(parentUnitId) |
| committee deleted | onCommitteeDeleted(parentUnitId) |
| manager committee assigned / revoked | onManagerAssignmentChanged(managerUserId) |

Seeds and raw SQL scripts bypass the hooks: clear `access:*` keys afterwards.
If a hook throws after commit, access can be stale for up to 300 s. Log it and retry.

## Required from the schema (S1-6)
- role_assignments.starts_at / ends_at: timestamptz.

## Swagger permission notes
Swagger lists the role-permission keys associated with each route. If multiple
keys are listed, all are required; grants are active only within their
assignment dates and organizational-unit scope. The permission catalog and
descriptions are seeded by `AddPermissionsAndRoleAssignments`.

A route with no listed key has no matching route permission in the current
catalog; that does not make it public. Existing authentication, middleware,
and guards remain authoritative while the new access guard is being wired.

## Not decided yet
manager_committee_assignments does NOT grant anything in can(). The spec has not
decided whether managers perform admin actions, so access stays default deny.
The hook only refreshes the cache.
