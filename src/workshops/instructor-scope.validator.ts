import { BadRequestException } from '@nestjs/common';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { Society } from 'src/recruitment/enums/society.enum';

export function assertInstructorWorkshopSociety(
  workshopSociety: Society | null | undefined,
  instructorSociety: Society | null | undefined,
): void {
  if (
    !workshopSociety ||
    !instructorSociety ||
    workshopSociety !== instructorSociety
  ) {
    throw new BadRequestException(ERROR_MESSAGES.INSTRUCTOR_SCOPE_MISMATCH);
  }
}
