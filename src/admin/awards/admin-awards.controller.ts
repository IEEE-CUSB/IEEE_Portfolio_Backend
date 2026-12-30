import {
  Controller,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseUUIDPipe,
  UploadedFile,
  UseInterceptors,
  UseGuards,
  Req,
} from '@nestjs/common';
import {
  ApiBody,
  ApiBearerAuth,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminAwardsService } from './admin-awards.service';
import { CreateAwardDto } from './dto/create-award.dto';
import { UpdateAwardDto } from './dto/update-award.dto';
import {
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
  admin_create_award_swagger,
  admin_update_award_swagger,
  admin_delete_award_swagger,
  admin_upload_award_image_swagger,
  admin_delete_award_image_swagger,
} from './admin-awards.swagger';
import { ResponseMessage } from 'src/decorators/response-message.decorator';

import { PermissionGuard } from 'src/rbac/helpers/permission.guard';
import { RequirePermission } from 'src/rbac/helpers/require-permission.decorator';

@ApiTags('admin/awards')
@Controller('admin/awards')
@ApiBearerAuth()
@UseGuards(PermissionGuard)
export class AdminAwardsController {
  constructor(private readonly adminAwardsService: AdminAwardsService) {}

  @Post()
  @RequirePermission('award:create')
  @ApiOperation(admin_create_award_swagger.operation)
  @ApiCreatedResponse(admin_create_award_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.AWARD_CREATED)
  create(@Body() createAwardDto: CreateAwardDto, @Req() req: any) {
    return this.adminAwardsService.create(createAwardDto, req.user.id);
  }

  @Patch(':id')
  @RequirePermission('award:update')
  @ApiOperation(admin_update_award_swagger.operation)
  @ApiOkResponse(admin_update_award_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.AWARD_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.AWARD_UPDATED)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateAwardDto: UpdateAwardDto,
    @Req() req: any,
  ) {
    return this.adminAwardsService.update(id, updateAwardDto, req.user.id);
  }

  @Post(':id/image')
  @RequirePermission('award:update')
  @UseInterceptors(FileInterceptor('image'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(admin_upload_award_image_swagger.body)
  @ApiOperation(admin_upload_award_image_swagger.operation)
  @ApiCreatedResponse(admin_upload_award_image_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.AWARD_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_UPLOADED)
  uploadImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: any,
    @Req() req: any,
  ) {
    return this.adminAwardsService.uploadImage(id, image, req.user.id);
  }

  @Delete(':id/image')
  @RequirePermission('award:update')
  @ApiOperation(admin_delete_award_image_swagger.operation)
  @ApiOkResponse(admin_delete_award_image_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.AWARD_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_DELETED)
  removeImage(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.adminAwardsService.removeImage(id, req.user.id);
  }

  @Delete(':id')
  @RequirePermission('award:delete')
  @ApiOperation(admin_delete_award_swagger.operation)
  @ApiOkResponse(admin_delete_award_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.AWARD_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.AWARD_DELETED)
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.adminAwardsService.remove(id, req.user.id);
  }
}
