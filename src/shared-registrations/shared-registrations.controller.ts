import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ResponseMessage } from 'src/decorators/response-message.decorator';
import { SharedApplicationDecisionDto } from 'src/admin/recruitment/dto/shared-application-decision.dto';
import { SharedRegistrationsService } from './shared-registrations.service';

const INVALID_LINK = 'This registrations share link is invalid or expired';

/**
 * Public (token-based) endpoints: whoever holds a valid share link (7 days)
 * can see an event's or workshop's registrations and decide pending ones.
 */
@ApiTags('Shared Registrations')
@Controller('shared-registrations')
export class SharedRegistrationsController {
  constructor(private readonly service: SharedRegistrationsService) {}

  @Get(':token')
  @ApiOperation({ summary: 'Registrations of a shared event or workshop' })
  @ApiOkResponse({ description: 'Shared registrations retrieved' })
  @ApiForbiddenResponse({ description: INVALID_LINK })
  @ApiNotFoundResponse({ description: 'Event or workshop not found' })
  @ResponseMessage('Shared registrations retrieved successfully')
  getShared(@Param('token') token: string) {
    return this.service.getShared(token);
  }

  @Get(':token/export/excel')
  @ApiOperation({ summary: 'Download the shared registrations as Excel' })
  @ApiProduces(
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @ApiForbiddenResponse({ description: INVALID_LINK })
  async exportExcel(@Param('token') token: string, @Res() res: Response) {
    const file = await this.service.exportExcel(token);
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${file.fileName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      'Cache-Control': 'no-store',
    });
    res.send(file.fileBuffer);
  }

  @Get(':token/:registrationId/cv')
  @ApiOperation({ summary: "A shared registrant's CV" })
  @ApiProduces('application/pdf')
  @ApiForbiddenResponse({ description: INVALID_LINK })
  @ApiNotFoundResponse({ description: 'Registration or CV not found' })
  async getCv(
    @Param('token') token: string,
    @Param('registrationId', ParseUUIDPipe) registrationId: string,
    @Res() res: Response,
  ) {
    const file = await this.service.getCv(token, registrationId);
    res.set({
      'Content-Type': file.contentType,
      'Content-Disposition': 'inline; filename="registrant-cv.pdf"',
    });
    res.send(file.fileBuffer);
  }

  @Patch(':token/:registrationId/status')
  @ApiOperation({
    summary: 'Accept or reject a pending registration through a share link',
    description:
      'The decision is final and sends the decision email. Requires acknowledged=true and the signer name; the signer, IP and user agent are logged.',
  })
  @ApiOkResponse({ description: 'Registration status updated' })
  @ApiBadRequestResponse({
    description: 'Already decided, event full, or pledge not accepted',
  })
  @ApiForbiddenResponse({ description: INVALID_LINK })
  @ApiNotFoundResponse({ description: 'Registration not found' })
  @ResponseMessage('Registration status updated')
  decide(
    @Param('token') token: string,
    @Param('registrationId', ParseUUIDPipe) registrationId: string,
    @Body() dto: SharedApplicationDecisionDto,
    @Req() req: Request,
  ) {
    const forwarded = req.headers['x-forwarded-for'];
    const ip =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded)
        ?.split(',')[0]
        .trim() || req.ip;
    return this.service.decide(
      token,
      registrationId,
      dto.status,
      dto.signed_by.trim(),
      { ip, userAgent: req.headers['user-agent'] },
      dto.message,
    );
  }
}
