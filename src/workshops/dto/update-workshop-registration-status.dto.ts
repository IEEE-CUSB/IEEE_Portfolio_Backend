import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { WorkshopRegistrationStatus } from '../entities/workshop-registration.entity';

export class UpdateWorkshopRegistrationStatusDto {
  @ApiProperty({
    description: 'Registration status',
    enum: WorkshopRegistrationStatus,
    example: WorkshopRegistrationStatus.ACCEPTED,
  })
  @IsEnum(WorkshopRegistrationStatus)
  status!: WorkshopRegistrationStatus;

  @ApiPropertyOptional({
    description: 'Optional message explaining the decision',
    example: 'Congratulations! Your registration has been accepted.',
  })
  @IsOptional()
  @IsString()
  message?: string;
}
