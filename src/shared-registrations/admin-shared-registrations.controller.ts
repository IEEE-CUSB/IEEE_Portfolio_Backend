import { Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from 'src/decorators/response-message.decorator';
import { SharedRegistrationsService } from './shared-registrations.service';

/** Admin-only (the admin middleware covers every admin/* route). */
@ApiTags('Admin - Shared Registrations')
@ApiBearerAuth()
@Controller('admin')
export class AdminSharedRegistrationsController {
  constructor(private readonly service: SharedRegistrationsService) {}

  @Post('events/:id/registrations/share')
  @ApiOperation({
    summary: "Create a 7-day share link to an event's registrations",
  })
  @ApiCreatedResponse({ description: '{ token, expiresInDays }' })
  @ApiNotFoundResponse({ description: 'Event not found' })
  @ResponseMessage('Registrations share link created')
  shareEvent(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.createShare('event', id);
  }

  @Post('workshops/:id/registrations/share')
  @ApiOperation({
    summary: "Create a 7-day share link to a workshop's registrations",
  })
  @ApiCreatedResponse({ description: '{ token, expiresInDays }' })
  @ApiNotFoundResponse({ description: 'Workshop not found' })
  @ResponseMessage('Registrations share link created')
  shareWorkshop(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.createShare('workshop', id);
  }
}
