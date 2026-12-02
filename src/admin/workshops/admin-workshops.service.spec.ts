import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { CategoriesRepository } from 'src/categories/categories.repository';
import { CategoryType } from 'src/categories/entities/category.entity';
import { Instructor } from 'src/workshops/entities/instructor.entity';
import { WorkshopImage } from 'src/workshops/entities/workshop-image.entity';
import { WorkshopRegistration } from 'src/workshops/entities/workshop-registration.entity';
import { Workshop } from 'src/workshops/entities/workshop.entity';
import { Society } from 'src/recruitment/enums/society.enum';
import { User } from 'src/users/entities/user.entity';
import { MediaService } from 'src/media/media.service';
import { AdminWorkshopsService } from './admin-workshops.service';
import { CreateWorkshopDto } from './dto/create-workshop.dto';

jest.mock('src/media/media.service', () => ({
  MediaService: class MediaService {},
}));

describe('AdminWorkshopsService', () => {
  let service: AdminWorkshopsService;
  let workshopsRepository: {
    create: ReturnType<typeof jest.fn>;
    findOne: ReturnType<typeof jest.fn>;
    save: ReturnType<typeof jest.fn>;
  };
  let instructorsRepository: {
    find: ReturnType<typeof jest.fn>;
  };
  let categoriesRepository: {
    findById: ReturnType<typeof jest.fn>;
  };

  beforeEach(() => {
    workshopsRepository = {
      create: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(),
    };
    instructorsRepository = {
      find: jest.fn(),
    };
    categoriesRepository = {
      findById: jest.fn(),
    };

    service = new AdminWorkshopsService(
      workshopsRepository as unknown as Repository<Workshop>,
      instructorsRepository as unknown as Repository<Instructor>,
      {} as Repository<WorkshopImage>,
      {} as Repository<WorkshopRegistration>,
      {} as Repository<User>,
      {} as MediaService,
      categoriesRepository as unknown as CategoriesRepository,
    );
  });

  it('rejects a category owned by another resource type', async () => {
    categoriesRepository.findById.mockResolvedValue({
      type: CategoryType.EVENT,
    });

    await expect(
      service.create(
        { category_id: 'category-id' } as CreateWorkshopDto,
        { id: 'user-id' } as User,
      ),
    ).rejects.toMatchObject({ status: 400 });

    expect(workshopsRepository.create).not.toHaveBeenCalled();
  });

  it('rejects instructors from a different society when creating a workshop', async () => {
    categoriesRepository.findById.mockResolvedValue({
      type: CategoryType.WORKSHOP,
    });
    instructorsRepository.find.mockResolvedValue([
      { id: 'instructor-id', society: Society.CS },
    ]);

    await expect(
      service.create(
        {
          category_id: 'category-id',
          society: Society.PES,
          instructor_ids: ['instructor-id'],
          start_time: '2030-01-02T10:00:00.000Z',
          end_time: '2030-01-02T12:00:00.000Z',
          registration_deadline: '2030-01-01T10:00:00.000Z',
        } as CreateWorkshopDto,
        { id: 'user-id' } as User,
      ),
    ).rejects.toMatchObject({ status: 400 });

    expect(workshopsRepository.create).not.toHaveBeenCalled();
  });

  it('rejects instructors from a different society when updating a workshop', async () => {
    workshopsRepository.findOne.mockResolvedValue({
      id: 'workshop-id',
      society: Society.PES,
      instructors: [],
      start_time: new Date('2030-01-02T10:00:00.000Z'),
      end_time: new Date('2030-01-02T12:00:00.000Z'),
      registration_deadline: new Date('2030-01-01T10:00:00.000Z'),
    });
    instructorsRepository.find.mockResolvedValue([
      { id: 'instructor-id', society: Society.CS },
    ]);

    await expect(
      service.update('workshop-id', {
        instructor_ids: ['instructor-id'],
      }),
    ).rejects.toMatchObject({ status: 400 });

    expect(workshopsRepository.save).not.toHaveBeenCalled();
  });
});
