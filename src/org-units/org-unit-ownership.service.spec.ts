import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { OrgUnit, OrgUnitType } from './entities/org-unit.entity';
import { OrgUnitOwnershipService } from './org-unit-ownership.service';
import { describe, it } from 'node:test';

describe('OrgUnitOwnershipService', () => {
  const findOrgUnit = jest.fn();

  const orgUnitsRepository = {
    findOne: findOrgUnit,
  } as unknown as Repository<OrgUnit>;

  const service = new OrgUnitOwnershipService(orgUnitsRepository);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('assertOwnerType', () => {
    it.each([
      ['event', OrgUnitType.BRANCH],
      ['event', OrgUnitType.SOCIETY],
      ['event', OrgUnitType.COMMITTEE],
      ['workshop', OrgUnitType.BRANCH],
      ['workshop', OrgUnitType.SOCIETY],
      ['workshop', OrgUnitType.COMMITTEE],
      ['vacancy', OrgUnitType.BRANCH],
      ['vacancy', OrgUnitType.SOCIETY],
      ['award', OrgUnitType.BRANCH],
      ['award', OrgUnitType.SOCIETY],
      ['award', OrgUnitType.COMMITTEE],
    ] as const)('accepts %s ownership by %s', async (resource, type) => {
      findOrgUnit.mockResolvedValue({
        id: 'owner-id',
        type,
      });

      await expect(
        service.assertOwnerType('owner-id', resource),
      ).resolves.toBeUndefined();

      expect(findOrgUnit).toHaveBeenCalledWith({
        where: { id: 'owner-id' },
      });
    });

    it.each([
      ['event', 'unsupported'],
      ['workshop', 'unsupported'],
      ['vacancy', OrgUnitType.COMMITTEE],
      ['award', 'unsupported'],
    ] as const)('rejects owner type %s for %s', async (resource, type) => {
      findOrgUnit.mockResolvedValue({
        id: 'owner-id',
        type,
      });

      await expect(
        service.assertOwnerType('owner-id', resource),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects a nonexistent organization unit', async () => {
      findOrgUnit.mockResolvedValue(null);

      await expect(
        service.assertOwnerType('missing-id', 'event'),
      ).rejects.toThrow(BadRequestException);
    });

    it('allows a null owner without querying the repository', async () => {
      await expect(
        service.assertOwnerType(null, 'event'),
      ).resolves.toBeUndefined();

      expect(findOrgUnit).not.toHaveBeenCalled();
    });

    it('allows an undefined owner without querying the repository', async () => {
      await expect(
        service.assertOwnerType(undefined, 'event'),
      ).resolves.toBeUndefined();

      expect(findOrgUnit).not.toHaveBeenCalled();
    });
  });

  describe('assertOrgUnitExists', () => {
    it('allows an existing organization unit', async () => {
      findOrgUnit.mockResolvedValue({
        id: 'owner-id',
        type: OrgUnitType.BRANCH,
      });

      await expect(
        service.assertOrgUnitExists('owner-id'),
      ).resolves.toBeUndefined();
    });

    it('rejects a nonexistent organization unit', async () => {
      findOrgUnit.mockResolvedValue(null);

      await expect(service.assertOrgUnitExists('missing-id')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('allows a null organization unit without querying the repository', async () => {
      await expect(service.assertOrgUnitExists(null)).resolves.toBeUndefined();

      expect(findOrgUnit).not.toHaveBeenCalled();
    });
  });
});
