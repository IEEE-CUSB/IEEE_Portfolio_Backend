import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { EventRegistrationStatus } from '../entities/event-registration.entity';

export class UpdateRegistrationStatusDto {
  @ApiProperty({
    description: 'Registration status',
    enum: EventRegistrationStatus,
    example: EventRegistrationStatus.ACCEPTED,
  })
  @IsEnum(EventRegistrationStatus)
  status!: EventRegistrationStatus;

  @ApiPropertyOptional({
    description: 'Optional message explaining the decision',
    example: 'Congratulations! Your registration has been accepted.',
  })
  @IsOptional()
  @IsString()
  message?: string;
}
