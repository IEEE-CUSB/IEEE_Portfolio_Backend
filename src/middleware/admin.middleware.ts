import {
  Injectable,
  NestMiddleware,
  ForbiddenException,
  Inject,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

import { User } from 'src/users/entities/user.entity';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';

import { isAdminUser } from 'src/rbac/helpers/admin-role.util';
import { RBAC_MODE } from 'src/rbac/helpers/rbac-mode';
import type { RbacMode } from 'src/rbac/helpers/rbac-mode';

@Injectable()
export class AdminMiddleware implements NestMiddleware {
  constructor(
    @Inject(RBAC_MODE)
    private readonly rbacMode: RbacMode,
  ) {}

  use(req: Request & { user: User }, res: Response, next: NextFunction) {
    if (!req.user) {
      throw new ForbiddenException(ERROR_MESSAGES.FORBIDDEN_ACTION);
    }

    // Legacy mode: preserve the old admin-only behavior.
    // register PermissionGuard as a global APP_GUARD, then we would drop this
    if (this.rbacMode !== 'enforce') {
      if (!isAdminUser(req.user)) {
        throw new ForbiddenException(ERROR_MESSAGES.FORBIDDEN_ACTION);
      }
    }

    // Shadow and enforce modes delegate authorization to PermissionGuard.
    next();
  }
}
