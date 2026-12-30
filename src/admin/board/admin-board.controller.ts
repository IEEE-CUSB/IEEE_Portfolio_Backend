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
  Req,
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
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminBoardService } from './admin-board.service';
import { CreateBoardMemberDto } from './dto/create-board-member.dto';
import { UpdateBoardMemberDto } from './dto/update-board-member.dto';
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
  admin_create_board_member_swagger,
  admin_update_board_member_swagger,
  admin_delete_board_member_swagger,
  admin_upload_board_member_image_swagger,
  admin_delete_board_member_image_swagger,
} from './admin-board.swagger';
import { ResponseMessage } from 'src/decorators/response-message.decorator';
import { UseGuards } from '@nestjs/common';
import { PermissionGuard } from 'src/rbac/helpers/permission.guard';
import { RequirePermission } from 'src/rbac/helpers/require-permission.decorator';

@ApiTags('admin/board')
@Controller('admin/board')
@ApiBearerAuth()
@UseGuards(PermissionGuard)
export class AdminBoardController {
  constructor(private readonly adminBoardService: AdminBoardService) {}

  @Post()
  @RequirePermission('board:create')
  @ApiOperation(admin_create_board_member_swagger.operation)
  @ApiCreatedResponse(admin_create_board_member_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.BOARD_MEMBER_CREATED)
  create(@Body() createBoardMemberDto: CreateBoardMemberDto, @Req() req: any) {
    return this.adminBoardService.create(createBoardMemberDto, req.user.id);
  }

  @Patch(':id')
  @RequirePermission('board:update')
  @ApiOperation(admin_update_board_member_swagger.operation)
  @ApiOkResponse(admin_update_board_member_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.BOARD_MEMBER_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.BOARD_MEMBER_UPDATED)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateBoardMemberDto: UpdateBoardMemberDto,
    @Req() req: any,
  ) {
    return this.adminBoardService.update(id, updateBoardMemberDto, req.user.id);
  }

  @Post(':id/image')
  @RequirePermission('board:update')
  @UseInterceptors(FileInterceptor('image'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(admin_upload_board_member_image_swagger.body)
  @ApiOperation(admin_upload_board_member_image_swagger.operation)
  @ApiCreatedResponse(admin_upload_board_member_image_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.BOARD_MEMBER_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_UPLOADED)
  uploadImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @UploadedFile() image: any,
  ) {
    return this.adminBoardService.uploadImage(id, image, req.user.id);
  }

  @Delete(':id/image')
  @RequirePermission('board:update')
  @ApiOperation(admin_delete_board_member_image_swagger.operation)
  @ApiOkResponse(admin_delete_board_member_image_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.BOARD_MEMBER_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_DELETED)
  removeImage(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.adminBoardService.removeImage(id, req.user.id);
  }

  @Delete(':id')
  @RequirePermission('board:delete')
  @ApiOperation(admin_delete_board_member_swagger.operation)
  @ApiOkResponse(admin_delete_board_member_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.BOARD_MEMBER_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.BOARD_MEMBER_DELETED)
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.adminBoardService.remove(id, req.user.id);
  }
}
