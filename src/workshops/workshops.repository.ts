import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Workshop } from './entities/workshop.entity';
import { paginate, PaginatedResult } from 'src/common/utils/pagination.util';
import {
  WorkshopRegistration,
  WorkshopRegistrationStatus,
} from './entities/workshop-registration.entity';
import { WorkshopQuestion } from './entities/workshop-question.entity';

@Injectable()
export class WorkshopsRepository {
  constructor(
    @InjectRepository(Workshop)
    private readonly workshopRepository: Repository<Workshop>,
    @InjectRepository(WorkshopRegistration)
    private readonly registrationRepository: Repository<WorkshopRegistration>,
  ) {}

  async countRegistrationsByStatuses(
    workshopId: string,
    statuses: WorkshopRegistrationStatus[],
  ): Promise<number> {
    return this.registrationRepository.count({
      where: {
        workshop_id: workshopId,
        status: In(statuses),
      },
    });
  }

  async findRegistrationByWorkshopAndUser(
    workshopId: string,
    userId: string,
    statuses?: WorkshopRegistrationStatus[],
  ): Promise<WorkshopRegistration | null> {
    return this.registrationRepository.findOne({
      where: {
        workshop_id: workshopId,
        user_id: userId,
        ...(statuses ? { status: In(statuses) } : {}),
      },
    });
  }

  async findActiveRegistrationByWorkshopAndEmail(
    workshopId: string,
    email: string,
  ): Promise<WorkshopRegistration | null> {
    return this.registrationRepository
      .createQueryBuilder('reg')
      .leftJoin('reg.user', 'u')
      .where('reg.workshop_id = :workshopId', { workshopId })
      .andWhere('reg.status <> :cancelled', {
        cancelled: WorkshopRegistrationStatus.CANCELLED,
      })
      .andWhere(
        '(LOWER(reg.guest_email) = :email OR LOWER(u.email) = :email)',
        { email: email.trim().toLowerCase() },
      )
      .getOne();
  }

  async findAllPaginated(
    page: number,
    limit: number,
    includeUnpublished: boolean,
    search?: string,
    location?: string,
    category_id?: string,
  ): Promise<PaginatedResult<Workshop>> {
    const qb = this.workshopRepository
      .createQueryBuilder('workshop')
      .leftJoinAndSelect('workshop.images', 'images')
      .leftJoinAndSelect('workshop.instructors', 'instructors')
      .leftJoinAndSelect('workshop.category', 'category');

    if (!includeUnpublished) {
      qb.where('workshop.is_published = :is_published', { is_published: true });
    }

    qb.orderBy('workshop.start_time', 'ASC');
    if (search) {
      qb.andWhere(
        '(workshop.title ILIKE :search OR workshop.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (location) {
      qb.andWhere('workshop.location ILIKE :location', {
        location: `%${location}%`,
      });
    }

    if (category_id) {
      qb.andWhere('workshop.category_id = :category_id', { category_id });
    }
    return paginate(qb, { page, limit });
  }

  async findById(id: string): Promise<Workshop | null> {
    return this.workshopRepository.findOne({ where: { id } });
  }

  async findByIdWithRelations(id: string): Promise<Workshop | null> {
    return this.workshopRepository.findOne({
      where: { id },
      relations: ['images', 'instructors', 'category'],
    });
  }

  createRegistration(
    data: Partial<WorkshopRegistration>,
  ): WorkshopRegistration {
    return this.registrationRepository.create(data);
  }

  async saveRegistration(
    registration: WorkshopRegistration,
  ): Promise<WorkshopRegistration> {
    return this.registrationRepository.save(registration);
  }

  async findQuestions(workshopId: string): Promise<WorkshopQuestion[]> {
    const workshop = await this.workshopRepository.findOne({
      where: { id: workshopId },
      relations: ['questions'],
    });

    return (workshop?.questions ?? []).sort((a, b) => a.order - b.order);
  }
}
