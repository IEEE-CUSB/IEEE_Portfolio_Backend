import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  Req,
  ParseUUIDPipe,
  UseInterceptors,
  UseGuards,
  UploadedFile,
  UploadedFiles,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';

import { AdminWorkshopsService } from './admin-workshops.service';

import { CreateWorkshopDto } from './dto/create-workshop.dto';
import { UpdateWorkshopDto } from './dto/update-workshop.dto';
import { UpdateRegistrationStatusDto } from 'src/common/registrations/update-registration-status.dto';
import { BulkRegisterWorkshopUsersDto } from './dto/bulk-register-workshop-users.dto';
import { WorkshopRegistrationsQueryDto } from './dto/workshop-registrations-query.dto';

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

import { ResponseMessage } from 'src/decorators/response-message.decorator';

import {
  admin_create_workshop_swagger,
  admin_update_workshop_swagger,
  admin_delete_workshop_swagger,
  admin_upload_primary_workshop_image_swagger,
  admin_delete_primary_workshop_image_swagger,
  admin_upload_workshop_images_swagger,
  admin_delete_workshop_image_swagger,
  admin_get_workshop_registrations_swagger,
  admin_update_workshop_registration_status_swagger,
  admin_bulk_register_workshop_swagger,
} from './admin-workshops.swagger';

import { PermissionGuard } from 'src/rbac/helpers/permission.guard';
import { RequirePermission } from 'src/rbac/helpers/require-permission.decorator';

@ApiTags('admin/workshops')
@Controller('admin/workshops')
@ApiBearerAuth()
@UseGuards(PermissionGuard)
export class AdminWorkshopsController {
  constructor(private readonly adminWorkshopsService: AdminWorkshopsService) {}

  @Post()
  @RequirePermission('workshop:create')
  @ApiOperation(admin_create_workshop_swagger.operation)
  @ApiCreatedResponse(admin_create_workshop_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.WORKSHOP_INVALID_TIME_RANGE)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.WORKSHOP_CREATED)
  create(
    @Body() createWorkshopDto: CreateWorkshopDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminWorkshopsService.create(createWorkshopDto, req.user);
  }

  @Patch(':id')
  @RequirePermission('workshop:update')
  @ApiOperation(admin_update_workshop_swagger.operation)
  @ApiOkResponse(admin_update_workshop_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.WORKSHOP_INVALID_TIME_RANGE)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.WORKSHOP_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.WORKSHOP_UPDATED)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateWorkshopDto: UpdateWorkshopDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminWorkshopsService.update(id, updateWorkshopDto, req.user);
  }

  @Delete(':id')
  @RequirePermission('workshop:delete')
  @ApiOperation(admin_delete_workshop_swagger.operation)
  @ApiOkResponse(admin_delete_workshop_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.WORKSHOP_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.WORKSHOP_DELETED)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: User },
  ) {
    return this.adminWorkshopsService.remove(id, req.user);
  }

  @Post(':id/image')
  @RequirePermission('workshop:update')
  @UseInterceptors(FileInterceptor('image'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(admin_upload_primary_workshop_image_swagger.body)
  @ApiOperation(admin_upload_primary_workshop_image_swagger.operation)
  @ApiCreatedResponse(
    admin_upload_primary_workshop_image_swagger.responses.success,
  )
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.WORKSHOP_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_UPLOADED)
  uploadPrimaryImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: any,
    @Req() req: Request & { user: User },
  ) {
    return this.adminWorkshopsService.uploadPrimaryImage(id, image, req.user);
  }

  @Delete(':id/image')
  @RequirePermission('workshop:update')
  @ApiOperation(admin_delete_primary_workshop_image_swagger.operation)
  @ApiOkResponse(admin_delete_primary_workshop_image_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.WORKSHOP_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_DELETED)
  deletePrimaryImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: User },
  ) {
    return this.adminWorkshopsService.removePrimaryImage(id, req.user);
  }

  @Post(':id/images')
  @RequirePermission('workshop:update')
  @UseInterceptors(FilesInterceptor('images', 10))
  @ApiConsumes('multipart/form-data')
  @ApiBody(admin_upload_workshop_images_swagger.body)
  @ApiOperation(admin_upload_workshop_images_swagger.operation)
  @ApiCreatedResponse(admin_upload_workshop_images_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.WORKSHOP_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGES_UPLOADED)
  uploadImages(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() images: any[],
    @Req() req: Request & { user: User },
  ) {
    return this.adminWorkshopsService.addImages(id, images || [], req.user);
  }

  @Delete(':id/images/:imageId')
  @RequirePermission('workshop:update')
  @ApiOperation(admin_delete_workshop_image_swagger.operation)
  @ApiOkResponse(admin_delete_workshop_image_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.WORKSHOP_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_DELETED)
  deleteImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Req() req: Request & { user: User },
  ) {
    return this.adminWorkshopsService.removeImage(id, imageId, req.user);
  }

  @Get(':id/registrations')
  @RequirePermission('workshop:registrations:read')
  @ApiOperation(admin_get_workshop_registrations_swagger.operation)
  @ApiOkResponse(admin_get_workshop_registrations_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.WORKSHOP_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  getWorkshopRegistrations(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: WorkshopRegistrationsQueryDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminWorkshopsService.getWorkshopRegistrations(
      req.user,
      id,
      q.page,
      q.limit,
      q.search,
      q.username,
      q.email,
      q.university,
    );
  }

  @Patch(':id/registrations/:registrationId/status')
  @RequirePermission('workshop:registrations:update')
  @ApiOperation(admin_update_workshop_registration_status_swagger.operation)
  @ApiOkResponse(
    admin_update_workshop_registration_status_swagger.responses.success,
  )
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.WORKSHOP_FULL)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.WORKSHOP_REGISTRATION_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.WORKSHOP_REGISTRATION_STATUS_UPDATED)
  updateRegistrationStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('registrationId', ParseUUIDPipe) registrationId: string,
    @Body() updateStatusDto: UpdateRegistrationStatusDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminWorkshopsService.updateRegistrationStatus(
      id,
      registrationId,
      updateStatusDto.status,
      updateStatusDto.message,
      req.user,
    );
  }

  @Post(':id/bulk-register')
  @RequirePermission('workshop:registrations:bulk')
  @ApiOperation(admin_bulk_register_workshop_swagger.operation)
  @ApiCreatedResponse(admin_bulk_register_workshop_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiBadRequestErrorResponse('User(s) not found: <id1, id2>')
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.WORKSHOP_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage('Users registered successfully')
  bulkRegisterUsers(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() bulkRegisterDto: BulkRegisterWorkshopUsersDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminWorkshopsService.bulkRegisterUsers(
      id,
      bulkRegisterDto.user_ids,
      req.user,
    );
  }
}
