import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Logger,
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
import { StorageService } from 'src/storage/storage.service';
import {
  canTransition,
  RegistrationStatus,
  SEAT_TAKING,
} from 'src/common/registrations/registration-status';
import {
  resolveApplicant,
  withResolvedUser,
} from 'src/common/registrations/guest-applicant';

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
    private readonly storageService: StorageService,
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

  async create(dto: CreateEventDto, currentUser: User) {
    const { questions, ...fields } = dto;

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
          created_by: currentUser.id,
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

  async update(id: string, dto: UpdateEventDto) {
    const { questions, start_time, end_time, registration_deadline, ...rest } =
      dto;

    const event = await this.eventsRepository.findOne({ where: { id } });
    if (!event) throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);

    Object.assign(event, rest); // no questions, no date strings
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
  async uploadPrimaryImage(id: string, image: any) {
    const event = await this.eventsRepository.findOne({ where: { id } });

    if (!event) {
      throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
    }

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

  async removePrimaryImage(id: string) {
    const event = await this.eventsRepository.findOne({ where: { id } });

    if (!event) {
      throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
    }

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

  async remove(id: string) {
    const event = await this.eventsRepository.findOne({
      where: { id },
      relations: ['images', 'speakers'],
    });

    if (!event) {
      throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
    }

    const publicIdsToDelete = [
      event.image_public_id,
      ...(event.images || [])
        .map((image) => image.image_public_id)
        .filter(Boolean),
      ...(event.speakers || [])
        .map((speaker) => speaker.image_public_id)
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
  async addImages(eventId: string, files: any[]) {
    const event = await this.eventsRepository.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
    }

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

  async removeImage(eventId: string, imageId: string) {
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
    search?: string,
    username?: string,
    email?: string,
    university?: string,
  ) {
    const event = await this.eventsRepository.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
    }

    const skip = (page - 1) * limit;

    const qb = this.registrationsRepository
      .createQueryBuilder('registration')
      .leftJoinAndSelect('registration.user', 'user')
      .where('registration.event_id = :eventId', { eventId })
      .orderBy('registration.created_at', 'DESC')
      .skip(skip)
      .take(limit);

    if (search) {
      qb.andWhere(
        '(user.name ILIKE :search OR user.username ILIKE :search OR user.email ILIKE :search ' +
          'OR registration.guest_name ILIKE :search OR registration.guest_email ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (username) {
      qb.andWhere('user.username ILIKE :username', {
        username: `%${username}%`,
      });
    }

    if (email) {
      qb.andWhere(
        '(user.email ILIKE :email OR registration.guest_email ILIKE :email)',
        { email: `%${email}%` },
      );
    }

    if (university) {
      qb.andWhere(
        '(user.university = :university OR registration.guest_university = :university)',
        { university },
      );
    }

    const [registrations, total] = await qb.getManyAndCount();

    return {
      data: registrations.map((reg) => withResolvedUser(reg)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getRegistrationCv(eventId: string, registrationId: string) {
    const reg = await this.registrationsRepository.findOne({
      where: { id: registrationId, event_id: eventId },
      relations: ['user'],
    });
    if (!reg) {
      throw new NotFoundException(ERROR_MESSAGES.EVENT_REGISTRATION_NOT_FOUND);
    }
    const applicant = resolveApplicant(reg);
    if (!applicant.cv_file_key) {
      throw new NotFoundException('CV not found for this registration');
    }
    const file = await this.storageService.getFile(applicant.cv_file_key);
    const safeName = (applicant.name || 'applicant')
      .replace(/[^\w.-]+/g, '_')
      .slice(0, 60);
    return {
      fileBuffer: file.fileBuffer,
      contentType: file.contentType,
      fileName: `${safeName}_CV.pdf`,
    };
  }

  async updateRegistrationStatus(
    eventId: string,
    registrationId: string,
    status: EventRegistrationStatus,
    message?: string,
  ) {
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
  ): Promise<EventRegistration[]> {
    const event = await this.eventsRepository.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException(ERROR_MESSAGES.EVENT_NOT_FOUND);
    }

    const users = await this.usersRepository.find({
      where: { id: In(userIds) },
    });
    const missingUserIds = this.getMissingIds(
      userIds,
      users.map((user) => user.id),
    );

    if (missingUserIds.length > 0) {
      throw new BadRequestException(
        `User(s) not found: ${missingUserIds.join(', ')}`,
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

  private async sendEventDecisionEmail(
    registration: EventRegistration,
    status: RegistrationStatus,
    eventTitle: string,
    message?: string,
  ) {
    try {
      const applicant = resolveApplicant(registration);
      if (!applicant.email) {
        this.logger.warn(`No email found for registration ${registration.id}`);
        return;
      }

      await this.mailService.sendRegistrationResultEmail(applicant.email, {
        name: applicant.name ?? '',
        decision:
          status === RegistrationStatus.ACCEPTED ? 'accepted' : 'rejected',
        kind: 'event',
        title: eventTitle,
        message,
      });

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
