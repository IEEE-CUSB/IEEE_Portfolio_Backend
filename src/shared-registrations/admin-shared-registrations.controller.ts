import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from 'src/decorators/response-message.decorator';
import { SharedRegistrationsService } from './shared-registrations.service';

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const sendExcel = (
  res: Response,
  file: { fileBuffer: Buffer; fileName: string },
) => {
  res.set({
    'Content-Type': XLSX,
    'Content-Disposition': `attachment; filename="${file.fileName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    'Cache-Control': 'no-store',
  });
  res.send(file.fileBuffer);
};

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

  @Get('events/:id/registrations/export/excel')
  @ApiOperation({ summary: "Download an event's registrations as Excel" })
  @ApiProduces(XLSX)
  @ApiNotFoundResponse({ description: 'Event not found' })
  async exportEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    sendExcel(res, await this.service.exportExcelForAdmin('event', id));
  }

  @Get('workshops/:id/registrations/export/excel')
  @ApiOperation({ summary: "Download a workshop's registrations as Excel" })
  @ApiProduces(XLSX)
  @ApiNotFoundResponse({ description: 'Workshop not found' })
  async exportWorkshop(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    sendExcel(res, await this.service.exportExcelForAdmin('workshop', id));
  }
}
