import { EventsRepository } from './events.repository';

describe('EventsRepository.findAllPaginated', () => {
  it('uses two-step pagination so OneToMany images never skew total or page size', async () => {
    const idQb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([
        [{ id: 'ev-2' }, { id: 'ev-1' }],
        49,
      ]),
    };

    const hydrateQb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([
        { id: 'ev-1', title: 'Older', images: [{ sort_order: 0 }] },
        { id: 'ev-2', title: 'Newer', images: [{ sort_order: 0 }, { sort_order: 1 }] },
      ]),
    };

    const mockRepo = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce(idQb)
        .mockReturnValueOnce(hydrateQb),
    } as any;

    const repo = new EventsRepository(mockRepo);
    const [items, total] = await repo.findAllPaginated(1, 12, {
      publishedOnly: true,
    });

    // Exact total and page order preserved
    expect(total).toBe(49);
    expect(items.map((e) => e.id)).toEqual(['ev-2', 'ev-1']);
    // Step 1 selects IDs only (no leftJoinAndSelect), Step 2 hydrates relations
    expect(idQb.skip).toHaveBeenCalledWith(0);
    expect(idQb.take).toHaveBeenCalledWith(12);
    expect(hydrateQb.where).toHaveBeenCalledWith('event.id IN (:...ids)', {
      ids: ['ev-2', 'ev-1'],
    });
    expect(hydrateQb.orderBy).toHaveBeenCalledWith('images.sort_order', 'ASC');
  });
});
