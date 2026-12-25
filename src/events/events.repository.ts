import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Event } from './entities/event.entity';

export interface EventFilters {
  search?: string;
  location?: string;
  category_id?: string;
  status?: 'upcoming' | 'completed';
  sort?: 'asc' | 'desc';
  /** When true, only published events are returned. */
  publishedOnly: boolean;
}

/** Data access for events: every query on the events table lives here. */
@Injectable()
export class EventsRepository {
  constructor(
    @InjectRepository(Event)
    private readonly eventsRepository: Repository<Event>,
  ) {}

  async findAllPaginated(
    page: number,
    limit: number,
    filters: EventFilters,
  ): Promise<[Event[], number]> {
    const sortDir =
      filters.sort === 'asc'
        ? 'ASC'
        : filters.sort === 'desc'
          ? 'DESC'
          : filters.status === 'upcoming'
            ? 'ASC'
            : 'DESC';

    // Step 1: Paginate strictly on the events table (no OneToMany joins) so
    // gallery images never multiply rows or skew TypeORM's getManyAndCount().
    const idQuery = this.eventsRepository.createQueryBuilder('event');

    if (filters.publishedOnly) {
      idQuery.where('event.is_published = :is_published', {
        is_published: true,
      });
    }

    if (filters.status === 'upcoming') {
      idQuery.andWhere('event.end_time >= NOW()');
    } else if (filters.status === 'completed') {
      idQuery.andWhere('event.end_time < NOW()');
    }

    if (filters.search) {
      idQuery.andWhere(
        '(event.title ILIKE :search OR event.description ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    if (filters.location) {
      idQuery.andWhere('event.location ILIKE :location', {
        location: `%${filters.location}%`,
      });
    }

    if (filters.category_id) {
      idQuery.andWhere('event.category_id = :category_id', {
        category_id: filters.category_id,
      });
    }

    const [pageEvents, total] = await idQuery
      .select(['event.id', 'event.start_time'])
      .orderBy('event.start_time', sortDir)
      .addOrderBy('event.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    if (pageEvents.length === 0) {
      return [[], total];
    }

    // Step 2: Hydrate the exact page IDs with category & sorted gallery images.
    const ids = pageEvents.map((e) => e.id);
    const hydrated = await this.eventsRepository
      .createQueryBuilder('event')
      .leftJoinAndSelect('event.images', 'images')
      .leftJoinAndSelect('event.category', 'category')
      .where('event.id IN (:...ids)', { ids })
      .orderBy('images.sort_order', 'ASC')
      .getMany();

    const byId = new Map(hydrated.map((e) => [e.id, e]));
    const ordered = ids
      .map((id) => byId.get(id))
      .filter((e): e is Event => Boolean(e));

    return [ordered, total];
  }

  async findById(id: string): Promise<Event | null> {
    return this.eventsRepository.findOne({ where: { id } });
  }

  async findByIdWithRelations(id: string): Promise<Event | null> {
    return this.eventsRepository
      .createQueryBuilder('event')
      .leftJoinAndSelect('event.images', 'images')
      .leftJoinAndSelect('event.category', 'category')
      .leftJoinAndSelect('event.speakers', 'speakers')
      .where('event.id = :id', { id })
      .orderBy('images.sort_order', 'ASC')
      .addOrderBy('speakers.sort_order', 'ASC')
      .getOne();
  }
}
