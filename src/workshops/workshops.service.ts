import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Workshop } from './entities/workshop.entity';
import { WorkshopRegistrationStatus } from './entities/workshop-registration.entity';
import { User } from 'src/users/entities/user.entity';
import { RoleName } from 'src/roles/entities/role.entity';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { WorkshopsRepository } from './workshops.repository';

@Injectable()
export class WorkshopsService {
  private readonly activeRegistrationStatuses = [
    WorkshopRegistrationStatus.PENDING,
    WorkshopRegistrationStatus.ACCEPTED,
    WorkshopRegistrationStatus.ATTENDED,
  ];
  constructor(private readonly workshopsRepository: WorkshopsRepository) {}

  private async enrichWorkshopWithDetails(
    workshop: Workshop,
    currentUser?: User,
  ) {
    const registeredCount = await this.workshopsRepository.countRegistrationsByStatuses(
        workshop.id,
        this.activeRegistrationStatuses,
    );

    const remainingSpots = Math.max(0, workshop.capacity - registeredCount);
    const is_full = remainingSpots <= 0;

    const enrichedWorkshop: any = {
      ...workshop,
      remainingSpots,
      is_full,
    };

    if (currentUser) {
      const userRegistration = await this.workshopsRepository.findRegistrationByWorkshopAndUser(
          workshop.id,
          currentUser.id,
          this.activeRegistrationStatuses,
        );

      enrichedWorkshop.is_registered = !!userRegistration;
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

  async register(workshopId: string, currentUser: User) {
    const workshop = await this.workshopsRepository.findById(workshopId);

    if (!workshop) {
      throw new NotFoundException(ERROR_MESSAGES.WORKSHOP_NOT_FOUND);
    }

    if (new Date() > workshop.registration_deadline) {
      throw new BadRequestException(
        ERROR_MESSAGES.WORKSHOP_REGISTRATION_CLOSED,
      );
    }

    const registeredCount =
      await this.workshopsRepository.countRegistrationsByStatuses(
        workshopId,
        this.activeRegistrationStatuses,
    );

    if (registeredCount >= workshop.capacity) {
      throw new BadRequestException(ERROR_MESSAGES.WORKSHOP_FULL);
    }

    const existingRegistration =
      await this.workshopsRepository.findRegistrationByWorkshopAndUser(
        workshopId,
        currentUser.id,
    );

    if (
      existingRegistration &&
      existingRegistration.status !== WorkshopRegistrationStatus.CANCELLED &&
      existingRegistration.status !== WorkshopRegistrationStatus.REJECTED
    ) {
      throw new ConflictException(ERROR_MESSAGES.WORKSHOP_ALREADY_REGISTERED);
    }

    if (existingRegistration) {
      existingRegistration.status = WorkshopRegistrationStatus.PENDING;
      return this.workshopsRepository.saveRegistration(existingRegistration);
    }

    const registration = this.workshopsRepository.createRegistration({
      workshop_id: workshopId,
      user_id: currentUser.id,
      status: WorkshopRegistrationStatus.PENDING,
    });

    return this.workshopsRepository.saveRegistration(registration);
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
}
