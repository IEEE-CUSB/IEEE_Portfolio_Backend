import { ForbiddenException } from '@nestjs/common';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';

/** Admins choose per event, workshop, or vacancy whether registering needs a CV. */
export function assertCvIfRequired(
  target: { requires_cv: boolean },
  applicant: { cv_file_key?: string | null },
): void {
  if (target.requires_cv && !applicant.cv_file_key) {
    throw new ForbiddenException(ERROR_MESSAGES.CV_REQUIRED);
  }
}
