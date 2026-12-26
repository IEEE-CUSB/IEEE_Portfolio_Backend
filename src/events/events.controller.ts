import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiCreatedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import { EventsService } from './events.service';
import {
  ApiBadRequestErrorResponse,
  ApiConflictErrorResponse,
  ApiInternalServerError,
  ApiForbiddenErrorResponse,
  ApiNotFoundErrorResponse,
  ApiUnauthorizedErrorResponse,
} from 'src/decorators/swagger-error-responses.decorator';
import {
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
} from 'src/constants/swagger-messages';
import {
  cancel_event_registration_swagger,
  get_all_events_swagger,
  get_event_by_id_swagger,
  register_event_swagger,
} from './events.swagger';
import { ResponseMessage } from 'src/decorators/response-message.decorator';
import { User } from 'src/users/entities/user.entity';
import { OptionalJwtGuard } from 'src/auth/guards/optional-jwt.guard';
import { SubmitAnswersDto } from 'src/common/forms/register.dto';

@ApiTags('events')
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get()
  @UseGuards(OptionalJwtGuard)
  @ApiBearerAuth()
  @ApiOperation(get_all_events_swagger.operation)
  @ApiOkResponse(get_all_events_swagger.responses.success)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Search by title or description',
  })
  @ApiQuery({
    name: 'location',
    required: false,
    type: String,
    description: 'Filter by location',
  })
  @ApiQuery({
    name: 'category_id',
    required: false,
    type: String,
    description: 'Filter by event category ID',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['upcoming', 'completed'],
    description: 'Filter by upcoming/ongoing or completed events',
  })
  @ApiQuery({
    name: 'sort',
    required: false,
    enum: ['asc', 'desc'],
    description: 'Sort order by start_time (defaults to desc, or asc for upcoming)',
  })
  findAll(
    @Req() req: Request & { user?: User },
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Query('search') search?: string,
    @Query('location') location?: string,
    @Query('category_id') category_id?: string,
    @Query('include_unpublished') include_unpublished?: string,
    @Query('status') status?: string,
    @Query('sort') sort?: string,
  ) {
    const normalizedStatus =
      status === 'upcoming' || status === 'completed' ? status : undefined;
    const normalizedSort =
      sort === 'asc' || sort === 'desc' ? sort : undefined;

    return this.eventsService.findAll(
      parseInt(page),
      parseInt(limit),
      req.user,
      search,
      location,
      category_id,
      include_unpublished === 'true',
      normalizedStatus,
      normalizedSort,
    );
  }

  @Get(':id')
  @UseGuards(OptionalJwtGuard)
  @ApiBearerAuth()
  @ApiOperation(get_event_by_id_swagger.operation)
  @ApiOkResponse(get_event_by_id_swagger.responses.success)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user?: User },
  ) {
    return this.eventsService.findOne(id, req.user);
  }

  @Get(':id/questions')
  @ApiOperation({ summary: 'Get registration questions for an event' })
  @ApiOkResponse({ description: 'Questions retrieved successfully' })
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  getQuestions(@Param('id', ParseUUIDPipe) id: string) {
    return this.eventsService.getQuestions(id);
  }

  @UseGuards(OptionalJwtGuard)
  @Post(':id/register')
  @ApiBearerAuth()
  @ApiOperation(register_event_swagger.operation)
  // @ApiOkResponse(register_event_swagger.responses.success)
  @ApiCreatedResponse(register_event_swagger.responses.success) // was ApiOkResponse
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.EVENT_REGISTRATION_CLOSED)
  @ApiConflictErrorResponse(ERROR_MESSAGES.EVENT_ALREADY_REGISTERED)
  @ApiForbiddenErrorResponse(ERROR_MESSAGES.CV_REQUIRED)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.EVENT_REGISTERED)
  register(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user?: User },
    @Body() dto: SubmitAnswersDto,
  ) {
    return this.eventsService.register(
      id,
      req.user ?? null,
      dto?.answers,
      dto?.guest_info,
    );
  }

  @UseGuards(AuthGuard('jwt'))
  @Patch(':id/cancel')
  @ApiBearerAuth()
  @ApiOperation(cancel_event_registration_swagger.operation)
  @ApiOkResponse(cancel_event_registration_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.EVENT_REGISTRATION_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.EVENT_REGISTRATION_CANCELLED)
  cancelRegistration(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: User },
  ) {
    return this.eventsService.cancelRegistration(id, req.user);
  }
}
