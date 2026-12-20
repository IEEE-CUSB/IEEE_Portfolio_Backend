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
import { AccessService } from '../access/access.service';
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
 * Mode semantics
 *  off     – inert; legacy AdminMiddleware is the only gate.
 *  shadow  – evaluate the new system, log disagreements with legacy, ALWAYS return the legacy outcome.
 *  enforce – the new decision is authoritative (default-deny).
 * The new decision is fail-closed: undecorated route, missing user, missing unit, or any error => deny.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  private readonly logger = new Logger(PermissionGuard.name);
  private readonly mode: rbacMode.RbacMode;

  constructor(
    private readonly reflector: Reflector,
    private readonly access: AccessService,
    @Optional() @Inject(rbacMode.RBAC_MODE) mode?: rbacMode.RbacMode,
  ) {
    this.mode = mode ?? rbacMode.resolveRbacMode();
  }

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.mode === 'off') return true;

    const targets = [ctx.getHandler(), ctx.getClass()];

    // for public routes
    // get all and override gets the meta data of the exact route and if it is different than the class overall permission overrides it
    // checks the route first then the controller
    if (
      this.reflector.getAllAndOverride<boolean>(
        SKIP_PERMISSION_CHECK_KEY,
        targets,
      )
    )
      return true;

    const req = ctx.switchToHttp().getRequest();
    const legacyAllowed = isAdminUser(req.user); // result of admin middleware
    const next = await this.evaluate(
      req,
      this.reflector.getAllAndOverride<PermissionMetadata>(
        REQUIRE_PERMISSION_KEY,
        targets,
      ),
    ); // result of rbac

    if (this.mode === 'shadow') {
      if (next.allowed !== legacyAllowed) {
        // if rbac != admin middleware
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

      return legacyAllowed; // never alters existing behaviour
    }

    if (!next.allowed) throw new ForbiddenException(FORBIDDEN_ACTION);
    return true;
  }

  private async evaluate(
    req: any,
    meta?: PermissionMetadata,
  ): Promise<Decision> {
    // without decorator, returns false
    if (!meta) return { allowed: false, reason: 'no-permission-declared' };

    if (meta.access === undefined) {
      return { allowed: false, reason: 'missing-access-level' };
    }
    if (meta.access !== 'read' && meta.access !== 'write') {
      return { allowed: false, reason: 'invalid-access-level' };
    }

    const userId: string | undefined = req.user?.id;

    // no user
    if (!userId) return { allowed: false, reason: 'no-user' };

    try {
      // if read only, if user has permission on this unit allow
      // doesn't have to have a unit
      if (meta.access === 'read') {
        const ok = await this.access.hasPermissionAnywhere(
          userId,
          meta.permission,
        );
        return { allowed: ok, reason: ok ? 'granted' : 'no-grant' };
      }

      const unitId = meta.unit?.(req);
      if (!unitId) return { allowed: false, reason: 'write-without-unit' };
      const ok = await this.access.can(userId, meta.permission, unitId);

      return { allowed: ok, reason: ok ? 'granted' : 'no-grant-on-unit' };
    } catch (e) {
      return { allowed: false, reason: `error:${(e as Error).message}` };
    }
  }
}
