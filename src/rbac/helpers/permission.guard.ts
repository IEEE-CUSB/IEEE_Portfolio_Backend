import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isAdminUser } from './admin-role.util';
import {
  PermissionMetadata,
  REQUIRE_PERMISSION_KEY,
  SKIP_PERMISSION_CHECK_KEY,
} from './require-permission.decorator';
import * as rbacMode from './rbac-mode';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';

export const FORBIDDEN_ACTION = ERROR_MESSAGES.FORBIDDEN_ACTION;

interface Decision {
  allowed: boolean;
  reason: string;
}

/**
 * Mode semantics:
 * off     – inert; legacy AdminMiddleware is the only gate.
 * shadow  – evaluate route metadata and authentication, log disagreements
 *           with legacy, ALWAYS return the legacy outcome.
 * enforce – require explicit permission metadata and an authenticated user.
 *
 * Actual permission and organizational scope authorization are performed
 * by services using RbacService.assertCan() against the resource's actual
 * org_unit_id.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  private readonly logger = new Logger(PermissionGuard.name);
  private readonly mode: rbacMode.RbacMode;

  constructor(
    private readonly reflector: Reflector,
    @Optional() @Inject(rbacMode.RBAC_MODE) mode?: rbacMode.RbacMode,
  ) {
    this.mode = mode ?? rbacMode.resolveRbacMode();
  }

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.mode === 'off') return true;

    const targets = [ctx.getHandler(), ctx.getClass()];

    const skip = this.reflector.getAllAndOverride<boolean>(
      SKIP_PERMISSION_CHECK_KEY,
      targets,
    );

    if (skip) return true;

    const req = ctx.switchToHttp().getRequest();
    const legacyAllowed = isAdminUser(req.user);

    const metadata = this.reflector.getAllAndOverride<PermissionMetadata>(
      REQUIRE_PERMISSION_KEY,
      targets,
    );

    const next = this.evaluate(req, metadata);

    if (this.mode === 'shadow') {
      if (next.allowed !== legacyAllowed) {
        this.logger.warn(
          JSON.stringify({
            event: 'rbac.shadow.mismatch',
            method: req.method,
            path: req.route?.path ?? req.originalUrl,
            handler: `${ctx.getClass().name}.${ctx.getHandler().name}`,
            userId: req.user?.id,
            legacy: legacyAllowed,
            next: next.allowed,
            reason: next.reason,
          }),
        );
      }

      return legacyAllowed;
    }

    if (!next.allowed) {
      throw new ForbiddenException(FORBIDDEN_ACTION);
    }

    return true;
  }

  private evaluate(req: any, meta?: PermissionMetadata): Decision {
    if (!meta) {
      return { allowed: false, reason: 'no-permission-declared' };
    }

    if (!meta.permission?.trim()) {
      return { allowed: false, reason: 'invalid-permission-metadata' };
    }

    const userId: string | undefined = req.user?.id;

    if (!userId) {
      return { allowed: false, reason: 'no-user' };
    }

    return { allowed: true, reason: 'route-declared-and-authenticated' };
  }
}
