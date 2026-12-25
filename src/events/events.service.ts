import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import { Event } from './entities/event.entity';
import { EventQuestion } from './entities/event-question.entity';
import {
  EventRegistration,
  EventRegistrationStatus,
} from './entities/event-registration.entity';

import { EventsRepository } from './events.repository';
import { EventRegistrationsRepository } from './event-registrations.repository';

import { User } from 'src/users/entities/user.entity';
import { RoleName } from 'src/roles/entities/role.entity';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';

import { validateAnswers } from 'src/common/forms/validate-answers';

// Registrations that consume event capacity.
import { SEAT_TAKING } from 'src/common/registrations/registration-status';
import { assertCvIfRequired } from 'src/common/registrations/require-cv';

@Injectable()
export class EventsService {
  constructor(
    private readonly eventsRepository: EventsRepository,
    private readonly registrationsRepository: EventRegistrationsRepository,
    private readonly dataSource: DataSource,

    @InjectRepository(EventQuestion)
    private readonly questionsRepository: Repository<EventQuestion>,
  ) {}

  // Capacity and user-specific registration information.
  private async enrichEventWithDetails(event: Event, currentUser?: User) {
    const registeredCount = await this.registrationsRepository.countSpotHolding(
      event.id,
    );

    const remainingSpots = event.capacity - registeredCount;

    const enrichedEvent: any = {
      ...event,
      remainingSpots,
      is_full: remainingSpots <= 0,
    };

    if (currentUser) {
      const reg = await this.registrationsRepository.findActiveForUser(
        event.id,
        currentUser.id,
      );

      enrichedEvent.is_registered =
        !!reg &&
        ![
          EventRegistrationStatus.CANCELLED,
          EventRegistrationStatus.REJECTED,
        ].includes(reg.status);

      enrichedEvent.registration = reg;
    }

    return enrichedEvent;
  }

  async findAll(
    page: number = 1,
    limit: number = 10,
    currentUser?: User,
    search?: string,
    location?: string,
    category_id?: string,
    include_unpublished?: boolean,
    status?: 'upcoming' | 'completed',
    sort?: 'asc' | 'desc',
  ) {
    const isAdmin =
      currentUser?.role?.name === RoleName.ADMIN ||
      currentUser?.role?.name === RoleName.SUPER_ADMIN;

    const [events, total] = await this.eventsRepository.findAllPaginated(
      page,
      limit,
      {
        search,
        location,
        category_id,
        status,
        sort,
        publishedOnly: !(isAdmin && include_unpublished),
      },
    );

    const enrichedEvents = await Promise.all(
      events.map((event) => this.enrichEventWithDetails(event, currentUser)),
    );

    return {
      data: enrichedEvents,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string, currentUser?: User) {
    const event = await this.eventsRepository.findByIdWithRelations(id);

    if (!event) {
      throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
    }

    return this.enrichEventWithDetails(event, currentUser);
  }

  // Register a user for an event.
  async register(
    eventId: string,
    currentUser: User,
    answers?: Record<string, any>,
  ) {
    return this.dataSource.transaction(async (m) => {
      // Lock ONLY the event row.
      const event = await m.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!event) {
        throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
      }

      if (new Date() > event.registration_deadline) {
        throw new BadRequestException(ERROR_MESSAGES.EVENT_REGISTRATION_CLOSED);
      }

      assertCvIfRequired(event, currentUser);

      // Retrieve registration questions.
      const questions = await m.find(EventQuestion, {
        where: { event_id: eventId },
        order: { order: 'ASC' },
      });

      // Validate and create an answers snapshot.
      const snapshot = validateAnswers(questions, answers);

      const existing = await m.findOne(EventRegistration, {
        where: {
          event_id: eventId,
          user_id: currentUser.id,
        },
      });

      // Only cancelled registrations can register again.
      if (existing && existing.status !== EventRegistrationStatus.CANCELLED) {
        throw new ConflictException(ERROR_MESSAGES.EVENT_ALREADY_REGISTERED);
      }

      // Count registrations consuming capacity.
      const taken = await m.count(EventRegistration, {
        where: {
          event_id: eventId,
          status: In(SEAT_TAKING),
        },
      });

      if (taken >= event.capacity) {
        throw new BadRequestException(ERROR_MESSAGES.EVENT_FULL);
      }

      const status = event.requires_approval
        ? EventRegistrationStatus.PENDING
        : EventRegistrationStatus.ACCEPTED;

      const registration =
        existing ??
        m.create(EventRegistration, {
          event_id: eventId,
          user_id: currentUser.id,
        });

      Object.assign(registration, {
        status,
        answers: snapshot,
      });

      return m.save(registration);
    });
  }

  // Cancel a registration.
  async cancelRegistration(eventId: string, currentUser: User) {
    const registration = await this.registrationsRepository.findByEventAndUser(
      eventId,
      currentUser.id,
    );

    if (!registration) {
      throw new NotFoundException(ERROR_MESSAGES.EVENT_REGISTRATION_NOT_FOUND);
    }

    if (
      ![
        EventRegistrationStatus.PENDING,
        EventRegistrationStatus.ACCEPTED,
      ].includes(registration.status)
    ) {
      throw new BadRequestException(
        'Only pending or accepted registrations can be cancelled.',
      );
    }

    registration.status = EventRegistrationStatus.CANCELLED;

    return this.registrationsRepository.save(registration);
  }

  async getQuestions(eventId: string) {
    const event = await this.eventsRepository.findById(eventId);
    if (!event) throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
    return this.questionsRepository.find({
      where: { event_id: eventId },
      order: { order: 'ASC' },
    });
  }
}
