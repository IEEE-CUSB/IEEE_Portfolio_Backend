import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Patch,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { ResponseMessage } from '../../decorators/response-message.decorator';
import { AdminRecruitmentService } from './admin-recruitment.service';
import { SharedApplicationDecisionDto } from './dto/shared-application-decision.dto';

/**
 * Public (token-based) endpoint: whoever holds a valid share link (30 days)
 * can accept or reject applications of that vacancy. Lives in the admin
 * module to reuse the decision + email logic, but is mounted outside
 * /admin so the admin auth middleware does not apply.
 */
@ApiTags('Recruitment')
@Controller('recruitment/shared-applications')
export class SharedApplicationDecisionController {
  constructor(
    private readonly adminRecruitmentService: AdminRecruitmentService,
  ) {}

  @Patch(':token/:applicationId/status')
  @ApiOperation({
    summary: 'Accept or reject an application through a share link',
    description:
      'Uses the share token created by an admin (valid 30 days). The decision is final and sends the decision email to the applicant. ' +
      'Requires acknowledged=true and the signer name; the signer, IP and user agent are logged.',
  })
  @ApiOkResponse({ description: 'Application status updated' })
  @ApiBadRequestResponse({
    description: 'Already decided, or pledge not accepted',
  })
  @ApiForbiddenResponse({
    description: 'This application share link is invalid or expired',
  })
  @ApiNotFoundResponse({ description: 'Application not found' })
  @ResponseMessage('Application status updated')
  decide(
    @Param('token') token: string,
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() dto: SharedApplicationDecisionDto,
    @Req() req: Request,
  ) {
    const forwarded = req.headers['x-forwarded-for'];
    const ip =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded)
        ?.split(',')[0]
        .trim() || req.ip;
    return this.adminRecruitmentService.decideSharedApplication(
      token,
      applicationId,
      dto.status,
      dto.signed_by.trim(),
      { ip, userAgent: req.headers['user-agent'] },
      dto.message,
    );
  }
}
