import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { RegistrationStatus } from './registration-status';

export class UpdateRegistrationStatusDto {
  @ApiProperty({
    enum: RegistrationStatus,
    example: RegistrationStatus.ACCEPTED,
    description: 'Registration status',
  })
  @IsEnum(RegistrationStatus)
  status!: RegistrationStatus;

  @ApiPropertyOptional({
    description: 'Optional message included in the decision email',
    example: 'Looking forward to seeing you!',
  })
  @IsOptional()
  @IsString()
  message?: string;
}
