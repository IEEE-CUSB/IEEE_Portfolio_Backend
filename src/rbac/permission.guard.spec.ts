import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { PermissionGuard } from './permission.guard';

describe('PermissionGuard access metadata', () => {
  const request = { user: { id: 'user-1' } };
  const context = (metadata: unknown) =>
    ({
      getHandler: () => 'handler',
      getClass: () => 'class',
      switchToHttp: () => ({ getRequest: () => request }),
      metadata,
    }) as unknown as ExecutionContext;

  const guardFor = (metadata: unknown, access: any = {}) => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string, targets: unknown[]) =>
        key === 'rbac:require-permission' && targets.includes('handler')
          ? metadata
          : undefined,
      ),
    };
    return new PermissionGuard(reflector as any, access, 'enforce' as any);
  };

  it('denies metadata with no access level', async () => {
    const access = { can: jest.fn(), hasPermissionAnywhere: jest.fn() };

    await expect(
      guardFor({ permission: 'event:update' }, access).canActivate(
        context({ permission: 'event:update' }),
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(access.can).not.toHaveBeenCalled();
    expect(access.hasPermissionAnywhere).not.toHaveBeenCalled();
  });

  it('denies metadata with an unrecognized access level', async () => {
    const access = { can: jest.fn(), hasPermissionAnywhere: jest.fn() };

    await expect(
      guardFor(
        { permission: 'event:update', access: 'admin' },
        access,
      ).canActivate(context({ permission: 'event:update', access: 'admin' })),
    ).rejects.toThrow(ForbiddenException);
    expect(access.can).not.toHaveBeenCalled();
    expect(access.hasPermissionAnywhere).not.toHaveBeenCalled();
  });
});
