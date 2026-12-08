import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  EventRegistration,
  EventRegistrationStatus,
} from './entities/event-registration.entity';

/** Statuses that consume event capacity. */
const SEAT_TAKING_STATUSES = [
  EventRegistrationStatus.ACCEPTED,
  EventRegistrationStatus.ATTENDED,
];

/** Statuses that indicate an active registration. */
const ACTIVE_STATUSES = [
  ...SEAT_TAKING_STATUSES,
  EventRegistrationStatus.PENDING,
];

@Injectable()
export class EventRegistrationsRepository {
  constructor(
    @InjectRepository(EventRegistration)
    private readonly registrationsRepository: Repository<EventRegistration>,
  ) {}

  /** Number of registrations currently consuming event capacity. */
  async countSpotHolding(eventId: string): Promise<number> {
    return this.registrationsRepository.count({
      where: {
        event_id: eventId,
        status: In(SEAT_TAKING_STATUSES),
      },
    });
  }

  /** The user's active registration, if any. */
  async findActiveForUser(
    eventId: string,
    userId: string,
  ): Promise<EventRegistration | null> {
    return this.registrationsRepository.findOne({
      where: {
        event_id: eventId,
        user_id: userId,
        status: In(ACTIVE_STATUSES),
      },
    });
  }

  /** The user's registration in any status. */
  async findByEventAndUser(
    eventId: string,
    userId: string,
  ): Promise<EventRegistration | null> {
    return this.registrationsRepository.findOne({
      where: {
        event_id: eventId,
        user_id: userId,
      },
    });
  }

  create(data: Partial<EventRegistration>): EventRegistration {
    return this.registrationsRepository.create(data);
  }

  async save(registration: EventRegistration): Promise<EventRegistration> {
    return this.registrationsRepository.save(registration);
  }
}
