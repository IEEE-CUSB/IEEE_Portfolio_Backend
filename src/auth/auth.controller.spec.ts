import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AccessService } from 'src/access/access.service';
import { OrgUnitType } from 'src/org-units/entities/org-unit.entity';

describe('AuthController', () => {
  let controller: AuthController;
  const access = { permissionsByUnit: jest.fn() };

  beforeEach(async () => {
    access.permissionsByUnit.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: {} },
        { provide: AccessService, useValue: access },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('GET /auth/me/access', () => {
    it("returns the current user's permissions per unit", async () => {
      const units = [
        {
          unitId: 'ras',
          name: 'RAS',
          type: OrgUnitType.SOCIETY,
          parentId: 'branch',
          permissions: ['event:read'],
        },
      ];
      access.permissionsByUnit.mockResolvedValue(units);

      const result = await controller.getMyAccess({
        user: { id: 'user-1' },
      } as any);

      expect(access.permissionsByUnit).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({ units });
    });

    it('returns an empty list when the user has no access', async () => {
      access.permissionsByUnit.mockResolvedValue([]);
      expect(
        await controller.getMyAccess({ user: { id: 'user-2' } } as any),
      ).toEqual({ units: [] });
    });
  });
});
