import { ForbiddenException } from '@nestjs/common';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';

/** Admins choose per event or workshop whether registering needs a CV. */
export function assertCvIfRequired(
  target: { requires_cv: boolean },
  user: { cv_file_key: string | null },
): void {
  if (target.requires_cv && !user.cv_file_key) {
    throw new ForbiddenException(ERROR_MESSAGES.CV_REQUIRED);
  }
}
