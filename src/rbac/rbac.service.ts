import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import { AccessService } from 'src/access/access.service';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import * as rbacMode from './helpers/rbac-mode';

@Injectable()
export class RbacService {
  private readonly logger = new Logger(RbacService.name);
  constructor(
    private readonly access: AccessService,
    @Inject(rbacMode.RBAC_MODE) private readonly mode: rbacMode.RbacMode,
  ) {}

  async assertCan(
    userId: string,
    permission: string,
    unitId: string | null | undefined,
  ) {
    if (this.mode === 'off') return;
    const allowed = unitId
      ? await this.access.can(userId, permission, unitId)
      : false;
    if (allowed) return;

    if (this.mode === 'shadow') {
      // legacy already allowed this admin in
      this.logger.warn(
        JSON.stringify({
          event: 'rbac.shadow.mismatch',
          source: 'service',
          userId,
          permission,
          unitId: unitId ?? null,
          legacy: true,
          next: false,
          reason: unitId ? 'no-grant-on-unit' : 'unowned-record',
        }),
      );
      return;
    }
    throw new ForbiddenException(ERROR_MESSAGES.FORBIDDEN_ACTION); // enforce
  }
}
