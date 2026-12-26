import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, DataSource } from 'typeorm';
import { Workshop } from 'src/workshops/entities/workshop.entity';
import { Instructor } from 'src/workshops/entities/instructor.entity';
import { WorkshopImage } from 'src/workshops/entities/workshop-image.entity';
import {
  WorkshopRegistration,
  WorkshopRegistrationStatus,
} from 'src/workshops/entities/workshop-registration.entity';
import { User } from 'src/users/entities/user.entity';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { CreateWorkshopDto } from './dto/create-workshop.dto';
import { UpdateWorkshopDto } from './dto/update-workshop.dto';
import { MediaService } from 'src/media/media.service';
import { resolveMediaFolder } from 'src/media/media.utils';
import { syncQuestions } from 'src/common/forms/sync-questions';
import { WorkshopQuestion } from 'src/workshops/entities/workshop-question.entity';
import { MailService } from 'src/mail/mail.service';
import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';
import {
  canTransition,
  RegistrationStatus,
  SEAT_TAKING,
} from 'src/common/registrations/registration-status';
import { RbacService } from 'src/rbac/rbac.service';

const WORKSHOPS_PRIMARY_MEDIA_FOLDER = resolveMediaFolder(
  'WORKSHOPS_PRIMARY_IMAGES_FILE_NAME',
  'workshops-primary',
);
const WORKSHOPS_GALLERY_MEDIA_FOLDER = resolveMediaFolder(
  'WORKSHOPS_IMAGES_FILE_NAME',
  'workshops',
);

@Injectable()
export class AdminWorkshopsService {
  constructor(
    @InjectRepository(Workshop)
    private readonly workshopsRepository: Repository<Workshop>,
    @InjectRepository(Instructor)
    private readonly instructorsRepository: Repository<Instructor>,
    @InjectRepository(WorkshopImage)
    private readonly workshopImagesRepository: Repository<WorkshopImage>,
    @InjectRepository(WorkshopRegistration)
    private readonly registrationsRepository: Repository<WorkshopRegistration>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly mediaService: MediaService,
    // @InjectRepository(WorkshopQuestion)
    // private readonly questionsRepository: Repository<WorkshopQuestion>,

    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
    private readonly orgUnitOwnershipService: OrgUnitOwnershipService,
    private readonly rbac: RbacService,
  ) {}
  private readonly logger = new Logger(AdminWorkshopsService.name);

  private getMissingIds(requestedIds: string[], foundIds: string[]) {
    const foundIdSet = new Set(foundIds);
    return requestedIds.filter((id) => !foundIdSet.has(id));
  }

  private validateWorkshopTimes(
    start_time: Date,
    end_time: Date,
    registration_deadline: Date,
  ) {
    if (end_time < new Date()) {
      throw new BadRequestException(ERROR_MESSAGES.WORKSHOP_END_TIME_IN_PAST);
    }

    if (start_time >= end_time) {
      throw new BadRequestException(ERROR_MESSAGES.WORKSHOP_INVALID_TIME_RANGE);
    }

    if (registration_deadline > start_time) {
      throw new BadRequestException(ERROR_MESSAGES.WORKSHOP_INVALID_TIME_RANGE);
    }
  }

  async create(createWorkshopDto: CreateWorkshopDto, currentUser: User) {
    const { instructor_ids, questions, ...rest } = createWorkshopDto;

    await this.rbac.assertCan(
      currentUser.id,
      'workshop:create',
      rest.org_unit_id,
    );

    const start_time = new Date(rest.start_time);
    const end_time = new Date(rest.end_time);
    const registration_deadline = new Date(rest.registration_deadline);

    this.validateWorkshopTimes(start_time, end_time, registration_deadline);

    let instructors: Instructor[] = [];

    if (instructor_ids?.length) {
      instructors = await this.instructorsRepository.find({
        where: { id: In(instructor_ids) },
      });

      const missingInstructorIds = this.getMissingIds(
        instructor_ids,
        instructors.map((instructor) => instructor.id),
      );

      if (missingInstructorIds.length > 0) {
        throw new BadRequestException(
          `Instructor(s) not found: ${missingInstructorIds.join(', ')}`,
        );
      }
    }

    // this.orgUnitOwnershipService.assertInstructorWorkshopScopes(
    //   instructors,
    //   rest.org_unit_id ?? null,
    // );

    const id = await this.dataSource.transaction(async (m) => {
      const saved = await m.save(
        m.create(Workshop, {
          ...rest,
          instructors,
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
          m.getRepository(WorkshopQuestion),
          'workshop_id',
          saved.id,
          questions,
        );
      }
      return saved.id;
    });

    return this.workshopsRepository.findOne({
      where: { id },
      relations: ['instructors', 'questions'],
    });
  }

  async update(
    id: string,
    updateWorkshopDto: UpdateWorkshopDto,
    currentUser: User,
  ) {
    const { instructor_ids, questions, org_unit_id, ...rest } =
      updateWorkshopDto;

    const workshop = await this.workshopsRepository.findOne({
      where: { id },
      // don't load questions so TypeORM doesn't try to manage that relation when saving
      relations: ['instructors'],
    });

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    // Check the current owner, and the new one if the workshop is moving.
    await this.rbac.assertCan(
      currentUser.id,
      'workshop:update',
      workshop.org_unit_id,
    );
    if (org_unit_id !== undefined && org_unit_id !== workshop.org_unit_id) {
      await this.rbac.assertCan(currentUser.id, 'workshop:update', org_unit_id);
    }

    const targetOrgUnitId = org_unit_id ?? workshop.org_unit_id;

    await this.orgUnitOwnershipService.assertOwnerType(
      targetOrgUnitId,
      'workshop',
    );

    if (instructor_ids !== undefined) {
      const instructors = await this.instructorsRepository.find({
        where: { id: In(instructor_ids) },
      });

      const missingInstructorIds = this.getMissingIds(
        instructor_ids,
        instructors.map((instructor) => instructor.id),
      );

      if (missingInstructorIds.length > 0) {
        throw new BadRequestException(
          `Instructor(s) not found: ${missingInstructorIds.join(', ')}`,
        );
      }

      workshop.instructors = instructors;
    }

    Object.assign(workshop, rest);
    if (org_unit_id !== undefined) workshop.org_unit_id = org_unit_id;

    // if (org_unit_id !== undefined || instructor_ids !== undefined) {
    //   this.orgUnitOwnershipService.assertInstructorWorkshopScopes(
    //     workshop.instructors ?? [],
    //     workshop.org_unit_id ?? null,
    //   );
    // }

    if (updateWorkshopDto.start_time) {
      workshop.start_time = new Date(updateWorkshopDto.start_time);
    }

    if (updateWorkshopDto.end_time) {
      workshop.end_time = new Date(updateWorkshopDto.end_time);
    }

    if (updateWorkshopDto.registration_deadline) {
      workshop.registration_deadline = new Date(
        updateWorkshopDto.registration_deadline,
      );
    }

    this.validateWorkshopTimes(
      workshop.start_time,
      workshop.end_time,
      workshop.registration_deadline,
    );

    await this.dataSource.transaction(async (m) => {
      await m.save(workshop);
      if (questions !== undefined) {
        await syncQuestions(
          m.getRepository(WorkshopQuestion),
          'workshop_id',
          id,
          questions,
        );
      }
    });

    return this.workshopsRepository.findOne({
      where: { id },
      relations: ['instructors', 'questions'],
    });
  }

  async uploadPrimaryImage(id: string, image: any, currentUser: User) {
    const workshop = await this.workshopsRepository.findOne({ where: { id } });

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    await this.rbac.assertCan(
      currentUser.id,
      'workshop:update',
      workshop.org_unit_id,
    );

    if (!image) {
      throw new BadRequestException(ERROR_MESSAGES.IMAGE_IS_REQUIRED);
    }

    const previousPublicId = workshop.image_public_id;
    const uploadedImage = await this.mediaService.uploadImage(
      image,
      WORKSHOPS_PRIMARY_MEDIA_FOLDER,
    );

    workshop.image_url = uploadedImage.url;
    workshop.image_public_id = uploadedImage.public_id;

    const savedWorkshop = await this.workshopsRepository.save(workshop);

    if (previousPublicId) {
      await this.mediaService.deleteImage(previousPublicId);
    }

    return savedWorkshop;
  }

  async removePrimaryImage(id: string, currentUser: User) {
    const workshop = await this.workshopsRepository.findOne({ where: { id } });

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    await this.rbac.assertCan(
      currentUser.id,
      'workshop:update',
      workshop.org_unit_id,
    );

    if (!workshop.image_public_id) {
      throw new NotFoundException(ERROR_MESSAGES.IMAGE_NOT_FOUND);
    }

    const publicId = workshop.image_public_id;
    workshop.image_url = null;
    workshop.image_public_id = null;

    await this.workshopsRepository.save(workshop);
    await this.mediaService.deleteImage(publicId);

    return workshop;
  }

  async remove(id: string, currentUser: User) {
    const workshop = await this.workshopsRepository.findOne({
      where: { id },
      relations: ['images'],
    });

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    await this.rbac.assertCan(
      currentUser.id,
      'workshop:delete',
      workshop.org_unit_id,
    );

    const publicIdsToDelete = [
      workshop.image_public_id,
      ...(workshop.images || [])
        .map((image) => image.image_public_id)
        .filter(Boolean),
    ].filter(Boolean) as string[];

    await this.workshopsRepository.remove(workshop);

    await Promise.all(
      publicIdsToDelete.map((publicId) =>
        this.mediaService.deleteImage(publicId),
      ),
    );

    return { success: true };
  }

  async addImages(workshopId: string, files: any[], currentUser: User) {
    const workshop = await this.workshopsRepository.findOne({
      where: { id: workshopId },
    });

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    await this.rbac.assertCan(
      currentUser.id,
      'workshop:update',
      workshop.org_unit_id,
    );

    if (!files || !files.length) {
      throw new BadRequestException(
        ERROR_MESSAGES.AT_LEAST_ONE_IMAGE_IS_REQUIRED,
      );
    }

    const existingCount = await this.workshopImagesRepository.count({
      where: { workshop_id: workshopId },
    });

    const uploadedImages = await Promise.all(
      files.map((file) =>
        this.mediaService.uploadImage(file, WORKSHOPS_GALLERY_MEDIA_FOLDER),
      ),
    );

    const images = uploadedImages.map((uploadedImage, index) =>
      this.workshopImagesRepository.create({
        workshop_id: workshopId,
        image_url: uploadedImage.url,
        image_public_id: uploadedImage.public_id,
        sort_order: existingCount + index,
      }),
    );

    return this.workshopImagesRepository.save(images);
  }

  async removeImage(workshopId: string, imageId: string, currentUser: User) {
    const workshop = await this.workshopsRepository.findOne({
      where: { id: workshopId },
    });

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    await this.rbac.assertCan(
      currentUser.id,
      'workshop:update',
      workshop.org_unit_id,
    );

    const image = await this.workshopImagesRepository.findOne({
      where: { id: imageId, workshop_id: workshopId },
    });

    if (!image) {
      throw new NotFoundException(ERROR_MESSAGES.IMAGE_NOT_FOUND);
    }

    if (image.image_public_id) {
      await this.mediaService.deleteImage(image.image_public_id);
    }

    await this.workshopImagesRepository.remove(image);

    return { success: true };
  }

  async getWorkshopRegistrations(
    currentUser: User,
    workshopId: string,
    page: number = 1,
    limit: number = 10,
    search?: string,
    username?: string,
    email?: string,
    university?: string,
  ) {
    const workshop = await this.workshopsRepository.findOne({
      where: { id: workshopId },
    });

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    await this.rbac.assertCan(
      currentUser.id,
      'workshop:registrations:read',
      workshop.org_unit_id,
    );

    const skip = (page - 1) * limit;

    const qb = this.registrationsRepository
      .createQueryBuilder('registration')
      .leftJoinAndSelect('registration.user', 'user')
      .where('registration.workshop_id = :workshopId', { workshopId })
      .orderBy('registration.created_at', 'DESC')
      .skip(skip)
      .take(limit);

    if (search) {
      qb.andWhere(
        '(user.name ILIKE :search OR user.username ILIKE :search OR user.email ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (username) {
      qb.andWhere('user.username ILIKE :username', {
        username: `%${username}%`,
      });
    }

    if (email) {
      qb.andWhere('user.email ILIKE :email', { email: `%${email}%` });
    }

    if (university) {
      qb.andWhere('user.university = :university', { university });
    }

    const [registrations, total] = await qb.getManyAndCount();

    return {
      data: registrations,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateRegistrationStatus(
    workshopId: string,
    registrationId: string,
    status: WorkshopRegistrationStatus,
    message: string | undefined,
    currentUser: User,
  ) {
    const workshop = await this.workshopsRepository.findOne({
      where: { id: workshopId },
    });

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    await this.rbac.assertCan(
      currentUser.id,
      'workshop:registrations:update',
      workshop.org_unit_id,
    );

    const { reg, workshopTitle } = await this.dataSource.transaction(
      async (m) => {
        const workshop = await m.findOne(Workshop, {
          where: { id: workshopId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!workshop) {
          throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
        }

        const reg = await m.findOne(WorkshopRegistration, {
          where: {
            id: registrationId,
            workshop_id: workshopId,
          },
          relations: ['user'],
        });

        if (!reg) {
          throw new NotFoundException(
            ERROR_MESSAGES.WORKSHOP_REGISTRATION_NOT_FOUND,
          );
        }

        if (!canTransition(reg.status, status)) {
          throw new BadRequestException(
            `Registration is ${reg.status} and can't become ${status}.`,
          );
        }

        if (status === WorkshopRegistrationStatus.ACCEPTED) {
          const taken = await m.count(WorkshopRegistration, {
            where: {
              workshop_id: workshopId,
              status: In(SEAT_TAKING),
            },
          });

          const alreadyTakingSeat = SEAT_TAKING.includes(reg.status);

          if (!alreadyTakingSeat && taken >= workshop.capacity) {
            throw new BadRequestException(ERROR_MESSAGES.WORKSHOP_FULL);
          }
        }

        reg.status = status;

        const savedReg = await m.save(reg);

        return {
          reg: savedReg,
          workshopTitle: workshop.title,
        };
      },
    );

    if (
      status === WorkshopRegistrationStatus.ACCEPTED ||
      status === WorkshopRegistrationStatus.REJECTED
    ) {
      await this.sendWorkshopDecisionEmail(reg, status, workshopTitle, message);
    }

    return reg;
  }

  async bulkRegisterUsers(
    workshopId: string,
    userIds: string[],
    currentUser: User,
  ): Promise<WorkshopRegistration[]> {
    const workshop = await this.workshopsRepository.findOne({
      where: { id: workshopId },
    });

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    await this.rbac.assertCan(
      currentUser.id,
      'workshop:registrations:bulk',
      workshop.org_unit_id,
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
        `User(s) not found: ${missingUserIds.join(', ')}`,
      );
    }

    const existingRegistrations = await this.registrationsRepository.find({
      where: {
        workshop_id: workshopId,
        user_id: In(userIds),
      },
    });

    const newRegistrations: WorkshopRegistration[] = [];
    const updatedRegistrations: WorkshopRegistration[] = [];

    for (const userId of userIds) {
      const existingReg = existingRegistrations.find(
        (reg) => reg.user_id === userId,
      );

      if (existingReg) {
        if (
          existingReg.status !== WorkshopRegistrationStatus.ACCEPTED &&
          existingReg.status !== WorkshopRegistrationStatus.ATTENDED
        ) {
          existingReg.status = WorkshopRegistrationStatus.ACCEPTED;
          updatedRegistrations.push(existingReg);
        }
      } else {
        const registration = this.registrationsRepository.create({
          workshop_id: workshopId,
          user_id: userId,
          status: WorkshopRegistrationStatus.ACCEPTED,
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

  private async sendWorkshopDecisionEmail(
    registration: WorkshopRegistration & {
      user?: { email?: string; name?: string };
    },
    status: RegistrationStatus,
    workshopTitle: string,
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
            status === WorkshopRegistrationStatus.ACCEPTED
              ? 'accepted'
              : 'rejected',
          kind: 'workshop',
          title: workshopTitle,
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
