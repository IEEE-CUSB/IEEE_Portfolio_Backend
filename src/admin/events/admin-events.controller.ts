import {
  Controller,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Get,
  Query,
  Req,
  ParseUUIDPipe,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { AdminEventsService } from './admin-events.service';
import { CreateEventDto } from 'src/admin/events/dto/create-event.dto';
import { UpdateEventDto } from 'src/admin/events/dto/update-event.dto';
// import { UpdateRegistrationStatusDto } from 'src/events/dto/update-registration-status.dto';
import { UpdateRegistrationStatusDto } from 'src/common/registrations/update-registration-status.dto';
import { BulkRegisterUsersDto } from 'src/admin/events/dto/bulk-register-users.dto';
import { User } from 'src/users/entities/user.entity';
import {
  ApiBadRequestErrorResponse,
  ApiForbiddenErrorResponse,
  ApiInternalServerError,
  ApiNotFoundErrorResponse,
  ApiUnauthorizedErrorResponse,
} from 'src/decorators/swagger-error-responses.decorator';
import {
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
} from 'src/constants/swagger-messages';
import {
  admin_create_event_swagger,
  admin_update_event_swagger,
  admin_delete_event_swagger,
  admin_upload_primary_event_image_swagger,
  admin_delete_primary_event_image_swagger,
  admin_upload_event_images_swagger,
  admin_delete_event_image_swagger,
  admin_get_event_registrations_swagger,
  admin_update_registration_status_swagger,
  admin_bulk_register_swagger,
} from './admin-events.swagger';
import { ResponseMessage } from 'src/decorators/response-message.decorator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import { PermissionGuard } from 'src/rbac/permission.guard';
import { RequirePermission } from 'src/rbac/require-permission.decorator';

@ApiTags('admin/events')
@Controller('admin/events')
@ApiBearerAuth()
@UseGuards(PermissionGuard)
export class AdminEventsController {
  constructor(private readonly adminEventsService: AdminEventsService) {}

  @Post()
  @RequirePermission('event:create', { access: 'write' })
  @ApiOperation(admin_create_event_swagger.operation)
  @ApiCreatedResponse(admin_create_event_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.EVENT_INVALID_TIME_RANGE)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.EVENT_CREATED)
  create(
    @Body() createEventDto: CreateEventDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminEventsService.create(createEventDto, req.user.id);
  }

  @Patch(':id')
  @RequirePermission('event:update', { access: 'write' })
  @ApiOperation(admin_update_event_swagger.operation)
  @ApiOkResponse(admin_update_event_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.EVENT_INVALID_TIME_RANGE)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.EVENT_UPDATED)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateEventDto: UpdateEventDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminEventsService.update(id, updateEventDto, req.user.id);
  }

  @Post(':id/image')
  @RequirePermission('event:update', { access: 'write' })
  @UseInterceptors(FileInterceptor('image'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(admin_upload_primary_event_image_swagger.body)
  @ApiOperation(admin_upload_primary_event_image_swagger.operation)
  @ApiCreatedResponse(
    admin_upload_primary_event_image_swagger.responses.success,
  )
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_UPLOADED)
  uploadPrimaryImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: any,
    @Req() req: Request & { user: User },
  ) {
    return this.adminEventsService.uploadPrimaryImage(id, image, req.user.id);
  }

  @Delete(':id/image')
  @RequirePermission('event:update', { access: 'write' })
  @ApiOperation(admin_delete_primary_event_image_swagger.operation)
  @ApiOkResponse(admin_delete_primary_event_image_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_DELETED)
  deletePrimaryImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: User },
  ) {
    return this.adminEventsService.removePrimaryImage(id, req.user.id);
  }

  @Delete(':id')
  @RequirePermission('event:delete', { access: 'write' })
  @ApiOperation(admin_delete_event_swagger.operation)
  @ApiOkResponse(admin_delete_event_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.EVENT_DELETED)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: User },
  ) {
    return this.adminEventsService.remove(id, req.user.id);
  }

  @Post(':id/images')
  @RequirePermission('event:update', { access: 'write' })
  @UseInterceptors(FilesInterceptor('images', 10))
  @ApiConsumes('multipart/form-data')
  @ApiBody(admin_upload_event_images_swagger.body)
  @ApiOperation(admin_upload_event_images_swagger.operation)
  @ApiCreatedResponse(admin_upload_event_images_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGES_UPLOADED)
  uploadImages(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() images: any[],
    @Req() req: Request & { user: User },
  ) {
    return this.adminEventsService.addImages(id, images || [], req.user.id);
  }

  @Delete(':id/images/:imageId')
  @RequirePermission('event:update', { access: 'write' })
  @ApiOperation(admin_delete_event_image_swagger.operation)
  @ApiOkResponse(admin_delete_event_image_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_DELETED)
  deleteImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Req() req: Request & { user: User },
  ) {
    return this.adminEventsService.removeImage(id, imageId, req.user.id);
  }

  @Get(':id/registrations')
  @RequirePermission('event:registrations:read', { access: 'read' })
  @ApiOperation(admin_get_event_registrations_swagger.operation)
  @ApiOkResponse(admin_get_event_registrations_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  getEventRegistrations(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PaginationQueryDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminEventsService.getEventRegistrations(
      id,
      q.page,
      q.limit,
      req.user.id,
    );
  }

  @Patch(':id/registrations/:registrationId/status')
  @RequirePermission('event:registrations:update', { access: 'write' })
  @ApiOperation(admin_update_registration_status_swagger.operation)
  @ApiOkResponse(admin_update_registration_status_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.EVENT_FULL)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_REGISTRATION_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.EVENT_REGISTRATION_STATUS_UPDATED)
  updateRegistrationStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('registrationId', ParseUUIDPipe) registrationId: string,
    @Body() updateStatusDto: UpdateRegistrationStatusDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminEventsService.updateRegistrationStatus(
      id,
      registrationId,
      updateStatusDto.status,
      req.user.id,
      updateStatusDto.message,
    );
  }

  @Post(':id/bulk-register')
  @RequirePermission('event:registrations:bulk', { access: 'write' })
  @ApiOperation(admin_bulk_register_swagger.operation)
  @ApiCreatedResponse(admin_bulk_register_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.USER_OR_MORE_USERS_NOT_FOUND)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(
    admin_bulk_register_swagger.responses.success.schema.example.message,
  )
  async bulkRegisterUsers(
    @Param('id', ParseUUIDPipe) eventId: string,
    @Body() bulkRegisterDto: BulkRegisterUsersDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminEventsService.bulkRegisterUsers(
      eventId,
      bulkRegisterDto.user_ids,
      req.user.id,
    );
  }
}
