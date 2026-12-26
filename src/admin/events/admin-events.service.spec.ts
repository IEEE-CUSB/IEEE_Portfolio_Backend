import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AdminEventsService } from './admin-events.service';

describe('AdminEventsService organizational scoping', () => {
  const event = {
    id: 'event-1',
    org_unit_id: 'unit-a',
    is_published: false,
    start_time: new Date('2030-01-01T10:00:00Z'),
    end_time: new Date('2030-01-01T12:00:00Z'),
    registration_deadline: new Date('2029-12-31T10:00:00Z'),
  } as any;

  let eventsRepository: any;
  let usersRepository: any;
  let registrationsRepository: any;
  let dataSource: any;
  let rbac: any;
  let service: AdminEventsService;

  beforeEach(() => {
    event.org_unit_id = 'unit-a';
    event.is_published = false;

    eventsRepository = {
      findOne: jest.fn(),
      save: jest.fn(),
    };

    usersRepository = { find: jest.fn() };

    registrationsRepository = {
      createQueryBuilder: jest.fn(),
    };

    dataSource = { transaction: jest.fn() };

    rbac = {
      assertCan: jest.fn().mockResolvedValue(undefined),
    };

    service = new AdminEventsService(
      eventsRepository,
      {},
      registrationsRepository,
      usersRepository,
      {},
      {},
      dataSource,
      {},
      { assertOwnerType: jest.fn() },
      rbac,
    );
  });

  it('allows an in-scope registration list', async () => {
    eventsRepository.findOne.mockResolvedValue(event);

    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest
        .fn()
        .mockResolvedValue([[{ id: 'registration-1' }], 1]),
    };

    registrationsRepository.createQueryBuilder.mockReturnValue(queryBuilder);

    await expect(
      service.getEventRegistrations('event-1', 1, 10, 'admin-1'),
    ).resolves.toEqual({
      data: [{ id: 'registration-1' }],
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    });

    expect(rbac.assertCan).toHaveBeenCalledWith(
      'admin-1',
      'event:registrations:read',
      'unit-a',
    );

    expect(queryBuilder.where).toHaveBeenCalledWith(
      'registration.event_id = :eventId',
      { eventId: 'event-1' },
    );
  });

  it('denies registration-list access when RBAC rejects the event unit', async () => {
    eventsRepository.findOne.mockResolvedValue(event);

    rbac.assertCan.mockRejectedValue(new ForbiddenException());

    await expect(
      service.getEventRegistrations('event-1', 1, 10, 'admin-1'),
    ).rejects.toThrow(ForbiddenException);

    expect(registrationsRepository.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('denies an update independently when RBAC excludes the event unit', async () => {
    eventsRepository.findOne.mockResolvedValue(event);

    rbac.assertCan.mockRejectedValue(new ForbiddenException());

    await expect(
      service.update('event-1', { title: 'Updated title' } as any, 'admin-1'),
    ).rejects.toThrow(ForbiddenException);

    expect(rbac.assertCan).toHaveBeenCalledWith(
      'admin-1',
      'event:update',
      'unit-a',
    );

    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('denies unauthorized bulk registration before loading users', async () => {
    eventsRepository.findOne.mockResolvedValue(event);

    rbac.assertCan.mockRejectedValue(new ForbiddenException());

    await expect(
      service.bulkRegisterUsers('event-1', ['user-1'], 'admin-1'),
    ).rejects.toThrow(ForbiddenException);

    expect(usersRepository.find).not.toHaveBeenCalled();
  });

  it('fails closed for a missing event or a null event unit', async () => {
    eventsRepository.findOne.mockResolvedValueOnce(null);

    await expect(
      service.bulkRegisterUsers('missing', ['user-1'], 'admin-1'),
    ).rejects.toThrow(NotFoundException);

    eventsRepository.findOne.mockResolvedValueOnce({
      ...event,
      org_unit_id: null,
    });

    rbac.assertCan.mockRejectedValue(new ForbiddenException());

    await expect(
      service.bulkRegisterUsers('event-1', ['user-1'], 'admin-1'),
    ).rejects.toThrow(ForbiddenException);

    expect(usersRepository.find).not.toHaveBeenCalled();
  });

  it('rejects unauthorized registration status updates before opening a transaction', async () => {
    eventsRepository.findOne.mockResolvedValue(event);

    rbac.assertCan.mockRejectedValue(new ForbiddenException());

    await expect(
      service.updateRegistrationStatus(
        'event-1',
        'registration-1',
        'confirmed' as any,
        'admin-1',
        undefined,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('checks both source and target units when moving an event', async () => {
    eventsRepository.findOne.mockResolvedValue(event);

    dataSource.transaction.mockImplementation(async (callback: any) =>
      callback({
        save: jest.fn(),
        getRepository: jest.fn(),
      }),
    );

    await service.update(
      'event-1',
      { org_unit_id: 'unit-b' } as any,
      'admin-1',
    );

    expect(rbac.assertCan).toHaveBeenNthCalledWith(
      1,
      'admin-1',
      'event:update',
      'unit-a',
    );

    expect(rbac.assertCan).toHaveBeenNthCalledWith(
      2,
      'admin-1',
      'event:update',
      'unit-b',
    );
  });

  it('uses event:publish for publication changes', async () => {
    eventsRepository.findOne.mockResolvedValue(event);

    dataSource.transaction.mockImplementation(async (callback: any) =>
      callback({ save: jest.fn() }),
    );

    await service.update('event-1', { is_published: true } as any, 'admin-1');

    expect(rbac.assertCan).toHaveBeenCalledWith(
      'admin-1',
      'event:publish',
      'unit-a',
    );
  });
});
