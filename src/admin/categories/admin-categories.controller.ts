import {
  Controller,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Get,
  ParseUUIDPipe,
  UseGuards,
  Req,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AdminCategoriesService } from './admin-categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import {
  ApiConflictErrorResponse,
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
  admin_create_category_swagger,
  admin_update_category_swagger,
  admin_delete_category_swagger,
} from './admin-categories.swagger';
import { ResponseMessage } from 'src/decorators/response-message.decorator';
import { PermissionGuard } from 'src/rbac/helpers/permission.guard';
import { RequirePermission } from 'src/rbac/helpers/require-permission.decorator';
import { User } from 'src/users/entities/user.entity';

@ApiTags('admin/categories')
@Controller('admin/categories')
@UseGuards(PermissionGuard)
@ApiBearerAuth()
export class AdminCategoriesController {
  constructor(
    private readonly adminCategoriesService: AdminCategoriesService,
  ) {}

  @Post()
  @ApiOperation(admin_create_category_swagger.operation)
  @ApiCreatedResponse(admin_create_category_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiConflictErrorResponse(ERROR_MESSAGES.CATEGORY_ALREADY_EXISTS)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.CATEGORY_CREATED)
  @RequirePermission('category:create')
  create(
    @Body() createCategoryDto: CreateCategoryDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminCategoriesService.create(createCategoryDto, req.user.id);
  }

  @Patch(':id')
  @ApiOperation(admin_update_category_swagger.operation)
  @ApiOkResponse(admin_update_category_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiConflictErrorResponse(ERROR_MESSAGES.CATEGORY_ALREADY_EXISTS)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.CATEGORY_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.CATEGORY_UPDATED)
  @RequirePermission('category:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateCategoryDto: UpdateCategoryDto,
    @Req() req: Request & { user: User },
  ) {
    return this.adminCategoriesService.update(
      id,
      updateCategoryDto,
      req.user.id,
    );
  }

  @Get(':id/usage')
  @ApiOperation({ summary: 'Get usage count of a category' })
  @ApiOkResponse({ description: 'Usage count retrieved successfully' })
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.CATEGORY_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage('Category usage retrieved successfully')
  @RequirePermission('category:read')
  getUsage(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: User },
  ) {
    return this.adminCategoriesService.getUsage(id, req.user.id);
  }

  @Delete(':id')
  @ApiOperation(admin_delete_category_swagger.operation)
  @ApiOkResponse(admin_delete_category_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiConflictErrorResponse(ERROR_MESSAGES.CATEGORY_HAS_COMMITTEES)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.CATEGORY_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.CATEGORY_DELETED)
  @RequirePermission('category:delete')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: User },
  ) {
    return this.adminCategoriesService.remove(id, req.user.id);
  }
}
