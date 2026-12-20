import type { Request, Response } from 'express';
import {
  Req,
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
  UseInterceptors,
  UseGuards,
  ClassSerializerInterceptor,
  Delete,
  UploadedFile,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiOkResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiQuery,
  ApiProduces,
  ApiBody,
  ApiConsumes,
} from '@nestjs/swagger';
import {
  ApiForbiddenErrorResponse,
  ApiInternalServerError,
  ApiNotFoundErrorResponse,
  ApiUnauthorizedErrorResponse,
} from '../../decorators/swagger-error-responses.decorator';
import {
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
} from '../../constants/swagger-messages';
import { AdminRecruitmentService } from './admin-recruitment.service';
import { CreateVacancyDto } from './dto/create-vacancy.dto';
import { UpdateVacancyDto } from './dto/update-vacancy.dto';
import { UpdateApplicationStatusDto } from './dto/update-application-status.dto';
import { VacanciesQueryDto } from './dto/vacancies-query.dto';
import { ApplicationsQueryDto } from './dto/applications-query.dto';
import { ResponseMessage } from '../../decorators/response-message.decorator';
// already imported from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { PermissionGuard } from '../../rbac/permission.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';
import {
  admin_create_vacancy_swagger,
  admin_update_vacancy_swagger,
  admin_get_vacancies_swagger,
  admin_get_applications_swagger,
  admin_update_application_status_swagger,
  admin_export_applications_swagger,
  admin_delete_vacancy_swagger,
  admin_view_application_cv_swagger,
} from './admin-recruitment.swagger';

@ApiTags('admin/recruitment')
@Controller('admin/recruitment')
@ApiBearerAuth()
@UseInterceptors(ClassSerializerInterceptor)
@UseGuards(PermissionGuard)
export class AdminRecruitmentController {
  constructor(
    private readonly adminRecruitmentService: AdminRecruitmentService,
  ) {}

  @Post('vacancies')
  @ApiOperation(admin_create_vacancy_swagger.operation)
  @ApiCreatedResponse(admin_create_vacancy_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.VACANCY_CREATED)
  @RequirePermission('vacancy:create', { access: 'write' })
  createVacancy(
    @Body() dto: CreateVacancyDto,
    @Req() req: Request & { user: any },
  ) {
    return this.adminRecruitmentService.createVacancy(dto, req.user.id);
  }

  @Patch('vacancies/:id')
  @ApiOperation(admin_update_vacancy_swagger.operation)
  @ApiBody({ type: UpdateVacancyDto })
  @ApiOkResponse(admin_update_vacancy_swagger.responses.success)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.VACANCY_NOT_FOUND)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.VACANCY_UPDATED)
  @RequirePermission('vacancy:update', { access: 'write' })
  updateVacancy(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVacancyDto,
    @Req() req: Request & { user: any },
  ) {
    return this.adminRecruitmentService.updateVacancy(id, dto, req.user.id);
  }

  @Get('vacancies')
  @ApiOperation(admin_get_vacancies_swagger.operation)
  @ApiOkResponse(admin_get_vacancies_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.VACANCIES_RETRIEVED)
  @RequirePermission('vacancy:update', { access: 'read' })
  getVacancies(
    @Req() req: Request & { user: any },
    @Query() query: VacanciesQueryDto,
  ) {
    return this.adminRecruitmentService.getVacancies(query, req.user.id);
  }

  @Get('vacancies/:id/applications')
  @ApiOperation(admin_get_applications_swagger.operation)
  @ApiOkResponse(admin_get_applications_swagger.responses.success)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.VACANCY_NOT_FOUND)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.APPLICATIONS_RETRIEVED)
  @RequirePermission('application:read', { access: 'read' })
  getApplications(
    @Param('id', ParseUUIDPipe) vacancyId: string,
    @Query() query: ApplicationsQueryDto,
    @Req() req: Request & { user: any },
  ) {
    return this.adminRecruitmentService.getApplications(
      vacancyId,
      query,
      req.user.id,
    );
  }

  @Post('vacancies/:id/applications/share')
  @ResponseMessage('Read-only application share link created')
  @RequirePermission('application:read', { access: 'write' })
  createApplicationShare(
    @Param('id', ParseUUIDPipe) vacancyId: string,
    @Req() req: Request & { user: any },
  ) {
    return this.adminRecruitmentService.createApplicationShare(
      vacancyId,
      req.user.id,
    );
  }

  @Patch('applications/:id/status')
  @ApiOperation(admin_update_application_status_swagger.operation)
  @ApiOkResponse(admin_update_application_status_swagger.responses.success)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.APPLICATION_NOT_FOUND)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.APPLICATION_STATUS_UPDATED)
  @RequirePermission('application:review', { access: 'write' })
  updateApplicationStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApplicationStatusDto,
    @Req() req: Request & { user: any },
  ) {
    return this.adminRecruitmentService.updateApplicationStatus(
      id,
      dto.status,
      dto.message,
      req.user.id,
    );
  }

  @Get('vacancies/:id/applications/export/excel')
  @ApiProduces(
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @ApiOperation(admin_export_applications_swagger.operation)
  @ApiOkResponse(admin_export_applications_swagger.responses.success)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.VACANCY_NOT_FOUND)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @RequirePermission('application:export', { access: 'read' })
  async exportApplicationsToExcel(
    @Param('id', ParseUUIDPipe) vacancyId: string,
    @Res() res: Response,
    @Req() req: Request & { user: any },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string,
  ) {
    const file = await this.adminRecruitmentService.exportApplicationsToExcel(
      vacancyId,
      req.user.id,
      startDate,
      endDate,
      search,
    );

    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${file.fileName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      'Cache-Control': 'no-store', // always the latest data
    });
    res.send(file.fileBuffer);
  }

  @Delete('vacancies/:id')
  @ApiOperation(admin_delete_vacancy_swagger.operation)
  @ApiOkResponse(admin_delete_vacancy_swagger.responses.success)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.VACANCY_NOT_FOUND)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.VACANCY_DELETED)
  @RequirePermission('vacancy:delete', { access: 'write' })
  deleteVacancy(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: any },
  ) {
    return this.adminRecruitmentService.deleteVacancy(id, req.user.id);
  }

  @Post('vacancies/:id/image')
  @UseInterceptors(FileInterceptor('image'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        image: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Upload vacancy image' })
  @ApiCreatedResponse({ description: 'Image uploaded successfully' })
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.VACANCY_NOT_FOUND)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_UPLOADED)
  @RequirePermission('vacancy:update', { access: 'write' })
  uploadVacancyImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: any,
    @Req() req: Request & { user: any },
  ) {
    return this.adminRecruitmentService.uploadVacancyImage(
      id,
      image,
      req.user.id,
    );
  }

  @Delete('vacancies/:id/image')
  @ApiOperation({ summary: 'Remove vacancy image' })
  @ApiOkResponse({ description: 'Image removed successfully' })
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.VACANCY_NOT_FOUND)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.IMAGE_DELETED)
  @RequirePermission('vacancy:update', { access: 'write' })
  removeVacancyImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: any },
  ) {
    return this.adminRecruitmentService.removeVacancyImage(id, req.user.id);
  }

  @Get('applications/:id/cv')
  @ApiOperation(admin_view_application_cv_swagger.operation)
  @ApiProduces('application/pdf', 'application/octet-stream')
  @ApiOkResponse(admin_view_application_cv_swagger.responses.success)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.APPLICATION_NOT_FOUND)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @RequirePermission('application:read', { access: 'read' })
  async viewApplicationCv(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
    @Req() req: Request & { user: any },
  ) {
    const file = await this.adminRecruitmentService.getApplicationCv(
      id,
      req.user.id,
    );
    res.set({
      'Content-Type': file.contentType,
      'Content-Disposition': `inline; filename="CV.pdf"`,
    });
    res.send(file.fileBuffer);
  }

  // Open to Admins and Super Admins (enforced by AdminMiddleware on /admin/*),
  // same as viewing an applicant's CV.
  @Get('file/download')
  @ApiOperation({ summary: 'Download/View an application file' })
  @ApiOkResponse({ description: 'File downloaded successfully' })
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.FORBIDDEN_ACTION)
  @RequirePermission('application:read', { access: 'read' })
  async downloadApplicationFile(
    @Query('key') fileKey: string,
    @Res() res: Response,
    @Req() req: Request & { user: any },
  ) {
    if (!fileKey) {
      return res.status(400).json({ message: 'File key is required' });
    }
    return this.adminRecruitmentService.downloadApplicationFile(
      fileKey,
      res,
      req.user.id,
    );
  }
}
