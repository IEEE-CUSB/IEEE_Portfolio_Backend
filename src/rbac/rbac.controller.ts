import {
  Body,
  Controller,
  Delete,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { SUCCESS_MESSAGES } from 'src/constants/swagger-messages';
import { ResponseMessage } from 'src/decorators/response-message.decorator';
import { GrantRoleDto } from 'src/roles/dto/grant-role.dto';
import { User } from 'src/users/entities/user.entity';
import { PermissionGuard } from './permission.guard';
import { RequirePermission } from './require-permission.decorator';
import { RoleAssignmentsService } from './role-assignments.service';

@Controller('rbac/assignments')
@ApiTags('rbac')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionGuard)
export class RbacController {
  constructor(private readonly assignments: RoleAssignmentsService) {}

  @Post()
  @RequirePermission('role:assign', { unit: (req) => req.body?.orgUnitId })
  @ApiOperation({ summary: 'Grant a role to a user on an org unit' })
  @ResponseMessage(SUCCESS_MESSAGES.ROLE_ASSIGNED)
  grant(@Body() dto: GrantRoleDto, @Req() req: Request & { user: User }) {
    return this.assignments.grant(req.user.id, dto);
  }

  // The unit is not in the URL, so the guard only checks "role:revoke anywhere".
  // The real per-unit check happens in RoleAssignmentsService.revoke().
  @Delete(':id')
  @RequirePermission('role:revoke', { access: 'read' })
  @ApiOperation({ summary: 'Revoke a role assignment' })
  @ResponseMessage(SUCCESS_MESSAGES.ROLE_ASSIGNMENT_REVOKED)
  revoke(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: User },
  ) {
    return this.assignments.revoke(req.user.id, id);
  }
}
