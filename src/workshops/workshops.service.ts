import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { Workshop } from './entities/workshop.entity';
import { WorkshopRegistrationStatus } from './entities/workshop-registration.entity';
import { WorkshopQuestion } from './entities/workshop-question.entity';
import { User } from 'src/users/entities/user.entity';
import { RoleName } from 'src/roles/entities/role.entity';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { WorkshopsRepository } from './workshops.repository';
import { validateAnswers } from 'src/common/forms/validate-answers';

import { SEAT_TAKING } from 'src/common/registrations/registration-status';
import { assertCvIfRequired } from 'src/common/registrations/require-cv';
import {
  GuestApplicantDto,
  toGuestColumns,
} from 'src/common/registrations/guest-applicant';

@Injectable()
export class WorkshopsService {
  constructor(private readonly workshopsRepository: WorkshopsRepository) {}

  private async enrichWorkshopWithDetails(
    workshop: Workshop,
    currentUser?: User,
  ) {
    const registeredCount =
      await this.workshopsRepository.countRegistrationsByStatuses(
        workshop.id,
        SEAT_TAKING,
      );

    const remainingSpots = Math.max(0, workshop.capacity - registeredCount);

    const enrichedWorkshop: any = {
      ...workshop,
      remainingSpots,
      is_full: remainingSpots <= 0,
    };

    if (currentUser) {
      // Fetch the latest registration regardless of status.
      const userRegistration =
        await this.workshopsRepository.findRegistrationByWorkshopAndUser(
          workshop.id,
          currentUser.id,
        );

      enrichedWorkshop.is_registered =
        !!userRegistration &&
        ![
          WorkshopRegistrationStatus.CANCELLED,
          WorkshopRegistrationStatus.REJECTED,
        ].includes(userRegistration.status);

      enrichedWorkshop.registration_id = userRegistration?.id || null;

      enrichedWorkshop.registration_status = userRegistration?.status || null;
    }

    return enrichedWorkshop;
  }

  async findAll(
    page: number = 1,
    limit: number = 10,
    currentUser?: User,
    search?: string,
    location?: string,
    category_id?: string,
    include_unpublished?: boolean,
  ) {
    const isAdmin =
      currentUser?.role?.name === RoleName.ADMIN ||
      currentUser?.role?.name === RoleName.SUPER_ADMIN;

    const paginatedWorkshops = await this.workshopsRepository.findAllPaginated(
      page,
      limit,
      Boolean(isAdmin && include_unpublished),
      search,
      location,
      category_id,
    );

    const enrichedWorkshops = await Promise.all(
      paginatedWorkshops.items.map((workshop) =>
        this.enrichWorkshopWithDetails(workshop, currentUser),
      ),
    );

    return {
      ...paginatedWorkshops,
      data: enrichedWorkshops,
    };
  }

  async findOne(id: string, currentUser?: User) {
    const workshop = await this.workshopsRepository.findByIdWithRelations(id);

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    return this.enrichWorkshopWithDetails(workshop, currentUser);
  }

  async register(
    workshopId: string,
    currentUser: User | null,
    answers?: Record<string, any>,
    guestInfo?: GuestApplicantDto,
  ) {
    const workshop = await this.workshopsRepository.findById(workshopId);

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    if (!currentUser && !workshop.allow_guest_registration) {
      throw new UnauthorizedException(
        'Please sign in to register for this workshop.',
      );
    }

    if (new Date() > workshop.registration_deadline) {
      throw new BadRequestException(
        ERROR_MESSAGES.WORKSHOP_REGISTRATION_CLOSED,
      );
    }

    if (!currentUser && !guestInfo) {
      throw new BadRequestException(
        'Applicant details are required to register without an account.',
      );
    }

    const guestCols =
      workshop.allow_guest_registration && guestInfo
        ? toGuestColumns(guestInfo)
        : {};

    const effectiveCv =
      guestCols.guest_cv_file_key ?? currentUser?.cv_file_key ?? null;
    assertCvIfRequired(workshop, { cv_file_key: effectiveCv });

    const questions = await this.workshopsRepository.findQuestions(workshopId);

    const snapshot = validateAnswers(questions, answers);

    let existingRegistration: Awaited<
      ReturnType<WorkshopsRepository['findRegistrationByWorkshopAndUser']>
    > = null;

    if (currentUser) {
      existingRegistration =
        await this.workshopsRepository.findRegistrationByWorkshopAndUser(
          workshopId,
          currentUser.id,
        );

      // Only CANCELLED registrations can register again.
      if (
        existingRegistration &&
        existingRegistration.status !== WorkshopRegistrationStatus.CANCELLED
      ) {
        throw new ConflictException(ERROR_MESSAGES.WORKSHOP_ALREADY_REGISTERED);
      }

      const emailToCheck = (
        guestCols.guest_email ?? currentUser.email
      )?.toLowerCase();
      if (emailToCheck) {
        const dupByEmail =
          await this.workshopsRepository.findActiveRegistrationByWorkshopAndEmail(
            workshopId,
            emailToCheck,
          );
        if (dupByEmail && dupByEmail.id !== existingRegistration?.id) {
          throw new ConflictException(
            ERROR_MESSAGES.WORKSHOP_ALREADY_REGISTERED,
          );
        }
      }
    } else {
      const dupByEmail =
        await this.workshopsRepository.findActiveRegistrationByWorkshopAndEmail(
          workshopId,
          guestCols.guest_email!,
        );
      if (dupByEmail) {
        throw new ConflictException(ERROR_MESSAGES.WORKSHOP_ALREADY_REGISTERED);
      }
    }

    const registeredCount =
      await this.workshopsRepository.countRegistrationsByStatuses(
        workshopId,
        SEAT_TAKING,
      );

    if (registeredCount >= workshop.capacity) {
      throw new BadRequestException(ERROR_MESSAGES.WORKSHOP_FULL);
    }

    const registration =
      existingRegistration ??
      this.workshopsRepository.createRegistration({
        workshop_id: workshopId,
        user_id: currentUser?.id ?? null,
      });

    Object.assign(registration, {
      status: WorkshopRegistrationStatus.PENDING,
      answers: snapshot,
      ...guestCols,
    });

    try {
      return await this.workshopsRepository.saveRegistration(registration);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as any).driverError?.code === '23505'
      ) {
        throw new ConflictException(ERROR_MESSAGES.WORKSHOP_ALREADY_REGISTERED);
      }

      throw error;
    }
  }

  async cancelRegistration(workshopId: string, currentUser: User) {
    const registration =
      await this.workshopsRepository.findRegistrationByWorkshopAndUser(
        workshopId,
        currentUser.id,
      );
    if (!registration) {
      throw new NotFoundException(
        ERROR_MESSAGES.WORKSHOP_REGISTRATION_NOT_FOUND,
      );
    }

    if (
      registration.status !== WorkshopRegistrationStatus.PENDING &&
      registration.status !== WorkshopRegistrationStatus.ACCEPTED
    ) {
      throw new BadRequestException(
        ERROR_MESSAGES.WORKSHOP_REGISTRATION_CANNOT_BE_CANCELLED,
      );
    }

    registration.status = WorkshopRegistrationStatus.CANCELLED;
    return this.workshopsRepository.saveRegistration(registration);
  }

  async getQuestions(workshopId: string) {
    const workshop = await this.workshopsRepository.findById(workshopId);
    if (!workshop)
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    return this.workshopsRepository.findQuestions(workshopId);
  }
}
