import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Logger,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, In } from 'typeorm';
import { Event } from 'src/events/entities/event.entity';
import { EventImage } from 'src/events/entities/event-image.entity';
import {
  EventRegistration,
  EventRegistrationStatus,
} from 'src/events/entities/event-registration.entity';
import { User } from 'src/users/entities/user.entity';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { CreateEventDto } from 'src/admin/events/dto/create-event.dto';
import { UpdateEventDto } from 'src/admin/events/dto/update-event.dto';
import { MediaService } from 'src/media/media.service';
import { resolveMediaFolder } from 'src/media/media.utils';
import { EventQuestion } from 'src/events/entities/event-question.entity';
import { syncQuestions } from 'src/common/forms/sync-questions';

import { MailService } from 'src/mail/mail.service';
import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';
import {
  canTransition,
  RegistrationStatus,
  SEAT_TAKING,
} from 'src/common/registrations/registration-status';
import { AccessService } from 'src/access/access.service';

const EVENTS_PRIMARY_MEDIA_FOLDER = resolveMediaFolder(
  'EVENTS_PRIMARY_IMAGES_FILE_NAME',
  'events-primary',
);
const EVENTS_GALLERY_MEDIA_FOLDER = resolveMediaFolder(
  'EVENTS_IMAGES_FILE_NAME',
  'events',
);

@Injectable()
export class AdminEventsService {
  constructor(
    @InjectRepository(Event)
    private readonly eventsRepository: Repository<Event>,

    @InjectRepository(EventImage)
    private readonly eventImagesRepository: Repository<EventImage>,

    @InjectRepository(EventRegistration)
    private readonly registrationsRepository: Repository<EventRegistration>,

    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,

    private readonly mediaService: MediaService,

    @InjectRepository(EventQuestion)
    private readonly questionsRepository: Repository<EventQuestion>,

    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
    private readonly orgUnitOwnershipService: OrgUnitOwnershipService,
    private readonly access: AccessService,
  ) {}

  private readonly logger = new Logger(AdminEventsService.name);

  private getMissingIds(requestedIds: string[], foundIds: string[]) {
    const foundIdSet = new Set(foundIds);
    return requestedIds.filter((id) => !foundIdSet.has(id));
  }

  private validateEventTimes(
    start_time: Date,
    end_time: Date,
    registration_deadline: Date,
  ) {
    if (start_time >= end_time) {
      throw new BadRequestException(ERROR_MESSAGES.EVENT_INVALID_TIME_RANGE);
    }

    if (registration_deadline > start_time) {
      throw new BadRequestException(ERROR_MESSAGES.EVENT_INVALID_TIME_RANGE);
    }
  }

  async create(dto: CreateEventDto, userId: string) {
    const { questions, ...fields } = dto;

    await this.assertEventUnitPermission(
      userId,
      'event:create',
      fields.org_unit_id,
    );

    await this.orgUnitOwnershipService.assertOwnerType(
      fields.org_unit_id,
      'event',
    );

    const start_time = new Date(fields.start_time);
    const end_time = new Date(fields.end_time);
    const registration_deadline = new Date(fields.registration_deadline);
    this.validateEventTimes(start_time, end_time, registration_deadline);

    // add transaction to make everything atomic
    const id = await this.dataSource.transaction(async (m) => {
      const saved = await m.save(
        m.create(Event, {
          ...fields,
          image_url: null,
          image_public_id: null,
          start_time,
          end_time,
          registration_deadline,
          created_by: userId,
        }),
      );
      if (questions?.length) {
        await syncQuestions(
          m.getRepository(EventQuestion),
          'event_id',
          saved.id,
          questions,
        );
      }
      return saved.id;
    });

    return this.eventsRepository.findOne({
      where: { id },
      relations: ['questions'],
    });
  }

  async update(id: string, dto: UpdateEventDto, userId: string) {
    const {
      questions,
      start_time,
      end_time,
      registration_deadline,
      org_unit_id,
      ...rest
    } = dto;

    const event = await this.eventsRepository.findOne({ where: { id } });
    if (!event) throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);

    const targetOrgUnitId =
      org_unit_id === undefined ? event.org_unit_id : org_unit_id;
    const changesOtherThanPublished =
      questions !== undefined ||
      org_unit_id !== undefined ||
      start_time !== undefined ||
      end_time !== undefined ||
      registration_deadline !== undefined ||
      Object.keys(rest).some((key) => key !== 'is_published');

    if (changesOtherThanPublished) {
      await this.assertEventUnitPermission(
        userId,
        'event:update',
        event.org_unit_id,
      );
      if (targetOrgUnitId !== event.org_unit_id) {
        await this.assertEventUnitPermission(
          userId,
          'event:update',
          targetOrgUnitId,
        );
      }
    }
    if (
      rest.is_published !== undefined &&
      rest.is_published !== event.is_published
    ) {
      await this.assertEventUnitPermission(
        userId,
        'event:publish',
        targetOrgUnitId,
      );
    }

    if (org_unit_id !== undefined) {
      await this.orgUnitOwnershipService.assertOwnerType(
        targetOrgUnitId,
        'event',
      );
    }

    Object.assign(event, rest); // no questions, no date strings
    if (org_unit_id !== undefined) event.org_unit_id = org_unit_id;
    if (start_time) event.start_time = new Date(start_time);
    if (end_time) event.end_time = new Date(end_time);
    if (registration_deadline)
      event.registration_deadline = new Date(registration_deadline);

    this.validateEventTimes(
      event.start_time,
      event.end_time,
      event.registration_deadline,
    );

    await this.dataSource.transaction(async (m) => {
      await m.save(event);
      if (questions !== undefined) {
        await syncQuestions(
          m.getRepository(EventQuestion),
          'event_id',
          id,
          questions,
        );
      }
    });

    return this.eventsRepository.findOne({
      where: { id },
      relations: ['questions'],
    });
  }

  // we have image for the event, in that case that is the primary image if the frontend wants to display only one
  // we have also event images for the event, those are the additional images that can be displayed in a gallery or slider on the frontend
  async uploadPrimaryImage(id: string, image: any, userId: string) {
    const event = await this.getEventOrFail(id);
    await this.assertEventUnitPermission(
      userId,
      'event:update',
      event.org_unit_id,
    );

    if (!image) {
      throw new BadRequestException(ERROR_MESSAGES.IMAGE_IS_REQUIRED);
    }

    const previousPublicId = event.image_public_id;
    const uploadedImage = await this.mediaService.uploadImage(
      image,
      EVENTS_PRIMARY_MEDIA_FOLDER,
    );

    event.image_url = uploadedImage.url;
    event.image_public_id = uploadedImage.public_id;

    const savedEvent = await this.eventsRepository.save(event);

    if (previousPublicId) {
      await this.mediaService.deleteImage(previousPublicId);
    }

    return savedEvent;
  }

  async removePrimaryImage(id: string, userId: string) {
    const event = await this.getEventOrFail(id);
    await this.assertEventUnitPermission(
      userId,
      'event:update',
      event.org_unit_id,
    );

    if (!event.image_public_id) {
      throw new NotFoundException(ERROR_MESSAGES.IMAGE_NOT_FOUND);
    }

    const publicId = event.image_public_id;
    event.image_url = null;
    event.image_public_id = null;

    await this.eventsRepository.save(event);
    await this.mediaService.deleteImage(publicId);

    return event;
  }

  async remove(id: string, userId: string) {
    const event = await this.eventsRepository.findOne({
      where: { id },
      relations: ['images'],
    });

    if (!event) {
      throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
    }
    await this.assertEventUnitPermission(
      userId,
      'event:delete',
      event.org_unit_id,
    );

    const publicIdsToDelete = [
      event.image_public_id,
      ...(event.images || [])
        .map((image) => image.image_public_id)
        .filter(Boolean),
    ].filter(Boolean) as string[];

    await this.eventsRepository.remove(event);

    await Promise.all(
      publicIdsToDelete.map((publicId) =>
        this.mediaService.deleteImage(publicId),
      ),
    );

    return {
      success: true,
    };
  }

  // for event images
  async addImages(eventId: string, files: any[], userId: string) {
    const event = await this.getEventOrFail(eventId);
    await this.assertEventUnitPermission(
      userId,
      'event:update',
      event.org_unit_id,
    );

    if (!files.length) {
      throw new BadRequestException(
        ERROR_MESSAGES.AT_LEAST_ONE_IMAGE_IS_REQUIRED,
      );
    }

    const existingCount = await this.eventImagesRepository.count({
      where: { event_id: eventId },
    });
    const uploadedImages = await Promise.all(
      files.map((file) =>
        this.mediaService.uploadImage(file, EVENTS_GALLERY_MEDIA_FOLDER),
      ),
    );

    const images = uploadedImages.map((uploadedImage, index) =>
      this.eventImagesRepository.create({
        event_id: eventId,
        image_url: uploadedImage.url,
        image_public_id: uploadedImage.public_id,
        sort_order: existingCount + index,
      }),
    );

    return this.eventImagesRepository.save(images);
  }

  async removeImage(eventId: string, imageId: string, userId: string) {
    const event = await this.getEventOrFail(eventId);
    await this.assertEventUnitPermission(
      userId,
      'event:update',
      event.org_unit_id,
    );
    const image = await this.eventImagesRepository.findOne({
      where: { id: imageId, event_id: eventId },
    });

    if (!image) {
      throw new NotFoundException(ERROR_MESSAGES.IMAGE_NOT_FOUND);
    }

    if (image.image_public_id) {
      await this.mediaService.deleteImage(image.image_public_id);
    }

    await this.eventImagesRepository.remove(image);

    return { success: true };
  }

  async getEventRegistrations(
    eventId: string,
    page: number = 1,
    limit: number = 10,
    userId: string,
  ) {
    const event = await this.getEventOrFail(eventId);
    if (!event.org_unit_id) {
      throw new ForbiddenException(ERROR_MESSAGES.FORBIDDEN_ACTION);
    }

    const readableUnitIds = await this.access.readableUnitIds(
      userId,
      'event:registrations:read',
    );
    if (!readableUnitIds.includes(event.org_unit_id)) {
      return { data: [], total: 0, page, limit, totalPages: 0 };
    }

    const skip = (page - 1) * limit;

    const [registrations, total] = await this.registrationsRepository
      .createQueryBuilder('registration')
      .leftJoinAndSelect('registration.user', 'user')
      .innerJoin('registration.event', 'event')
      .where('registration.event_id = :eventId', { eventId })
      .andWhere('event.org_unit_id IN (:...readableUnitIds)', {
        readableUnitIds,
      })
      .orderBy('registration.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: registrations,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateRegistrationStatus(
    eventId: string,
    registrationId: string,
    status: EventRegistrationStatus,
    userId: string,
    message?: string,
  ) {
    const event = await this.getEventOrFail(eventId);
    await this.assertEventUnitPermission(
      userId,
      'event:registrations:update',
      event.org_unit_id,
    );
    const { reg, eventTitle } = await this.dataSource.transaction(async (m) => {
      const event = await m.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!event) {
        throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
      }

      const reg = await m.findOne(EventRegistration, {
        where: {
          id: registrationId,
          event_id: eventId,
        },
        relations: ['user'],
      });

      if (!reg) {
        throw new NotFoundException(
          ERROR_MESSAGES.EVENT_REGISTRATION_NOT_FOUND,
        );
      }

      if (!canTransition(reg.status, status)) {
        throw new BadRequestException(
          `Registration is ${reg.status} and can't become ${status}.`,
        );
      }

      if (status === EventRegistrationStatus.ACCEPTED) {
        const taken = await m.count(EventRegistration, {
          where: {
            event_id: eventId,
            status: In(SEAT_TAKING),
          },
        });

        // Don't count an existing seat held by this registration twice.
        const alreadyTakingSeat = SEAT_TAKING.includes(reg.status);

        if (!alreadyTakingSeat && taken >= event.capacity) {
          throw new BadRequestException(ERROR_MESSAGES.EVENT_FULL);
        }
      }

      reg.status = status;

      const savedReg = await m.save(reg);

      return {
        reg: savedReg,
        eventTitle: event.title,
      };
    });

    // Send emails AFTER the transaction commits.
    if (
      status === EventRegistrationStatus.ACCEPTED ||
      status === EventRegistrationStatus.REJECTED
    ) {
      await this.sendEventDecisionEmail(reg, status, eventTitle, message);
    }

    return reg;
  }

  async bulkRegisterUsers(
    eventId: string,
    userIds: string[],
    userId: string,
  ): Promise<EventRegistration[]> {
    const event = await this.getEventOrFail(eventId);
    await this.assertEventUnitPermission(
      userId,
      'event:registrations:bulk',
      event.org_unit_id,
    );

    const users = await this.usersRepository.find({
      where: { id: In(userIds) },
    });
    const missingUserIds = this.getMissingIds(
      userIds,
      users.map((user) => user.id),
    );

    if (missingUserIds.length > 0) {
      throw new BadRequestException(
        `${ERROR_MESSAGES.USER_OR_MORE_USERS_NOT_FOUND}: ${missingUserIds.join(', ')}`,
      );
    }

    const existingRegistrations = await this.registrationsRepository.find({
      where: {
        event_id: eventId,
        user_id: In(userIds),
      },
    });

    const newRegistrations: EventRegistration[] = [];
    const updatedRegistrations: EventRegistration[] = [];

    for (const userId of userIds) {
      const existingReg = existingRegistrations.find(
        (reg) => reg.user_id === userId,
      );

      if (existingReg) {
        if (
          existingReg.status === EventRegistrationStatus.CANCELLED ||
          existingReg.status === EventRegistrationStatus.PENDING
        ) {
          existingReg.status = EventRegistrationStatus.ACCEPTED;
          updatedRegistrations.push(existingReg);
        }
      } else {
        // Create new registration
        const registration = this.registrationsRepository.create({
          event_id: eventId,
          user_id: userId,
          status: EventRegistrationStatus.ACCEPTED,
        });
        newRegistrations.push(registration);
      }
    }

    const saved = await this.registrationsRepository.save([
      ...newRegistrations,
      ...updatedRegistrations,
    ]);

    return saved;
  }

  private async getEventOrFail(id: string) {
    const event = await this.eventsRepository.findOne({ where: { id } });
    if (!event) throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
    return event;
  }

  private async assertEventUnitPermission(
    userId: string,
    permission: string,
    orgUnitId: string | null | undefined,
  ) {
    if (!orgUnitId) {
      throw new ForbiddenException(ERROR_MESSAGES.FORBIDDEN_ACTION);
    }
    if (!(await this.access.can(userId, permission, orgUnitId))) {
      throw new ForbiddenException(ERROR_MESSAGES.FORBIDDEN_ACTION);
    }
  }

  private async sendEventDecisionEmail(
    registration: EventRegistration & {
      user?: { email?: string; name?: string };
    },
    status: RegistrationStatus,
    eventTitle: string,
    message?: string,
  ) {
    try {
      if (!registration?.user?.email) {
        this.logger.warn(`No email found for registration ${registration.id}`);
        return;
      }

      await this.mailService.sendRegistrationResultEmail(
        registration.user.email,
        {
          name: registration.user.name,
          decision:
            status === RegistrationStatus.ACCEPTED ? 'accepted' : 'rejected',
          kind: 'event',
          title: eventTitle,
          message,
        },
      );

      this.logger.log(
        `Sent ${status} email for registration ${registration.id}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to send ${status} email for registration ${registration.id}`,
        error as Error,
      );
    }
  }
}
