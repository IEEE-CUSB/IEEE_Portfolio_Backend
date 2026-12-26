import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsObject, IsOptional, ValidateNested } from 'class-validator';
import { GuestApplicantDto } from '../registrations/guest-applicant';

export class SubmitAnswersDto {
  @ApiPropertyOptional({ example: { '<question-uuid>': 'My answer' } })
  @IsOptional()
  @IsObject()
  answers?: Record<string, any>;

  @ApiPropertyOptional({
    type: () => GuestApplicantDto,
    description:
      'Applicant profile details (required for guests when allow_guest_registration is enabled; optional override for signed-in users).',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => GuestApplicantDto)
  guest_info?: GuestApplicantDto;
}
