import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsUUID,
} from 'class-validator';

export class GrantRoleDto {
  @ApiProperty({
    description: 'The user who will receive the role',
    example: '3f2b8c1e-9a4d-4e6b-8c11-2d7a5b9e0f34',
  })
  @IsUUID()
  userId!: string;

  @ApiProperty({
    description: 'The role to grant',
    example: '7a1c4d52-0b3e-4f98-a6d2-5e8f1c9b2a10',
  })
  @IsUUID()
  roleId!: string;

  @ApiProperty({
    description: 'The org unit (branch, society or committee) the role applies to',
    example: 'b5d9e3a7-2c46-4a18-9f05-6e1d8c3b7a42',
  })
  @IsUUID()
  orgUnitId!: string;

  @ApiPropertyOptional({
    description: 'Also cover every unit below the chosen one',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  inheritDown?: boolean;

  @ApiPropertyOptional({
    description: 'When the role becomes active. Defaults to now.',
    example: '2026-12-20T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional({
    description: 'When the role expires. Empty means it never expires.',
    example: '2027-06-30T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  endsAt?: string;
}