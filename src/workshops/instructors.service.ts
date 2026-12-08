import { Injectable, NotFoundException } from '@nestjs/common';

import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { InstructorRepository } from './instructors.repository';

@Injectable()
export class InstructorsService {
  constructor(
    private readonly instructorsRepository: InstructorRepository,
  ) {}

  async findAll() {
    return this.instructorsRepository.findAllSorted();
  }

  async findOne(id: string) {
    const instructor = await this.instructorsRepository.findByIdWithWorkshops(id);

    if (!instructor) {
      throw new NotFoundException(ERROR_MESSAGES.INSTRUCTOR_NOT_FOUND);
    }

    return instructor;
  }
}
