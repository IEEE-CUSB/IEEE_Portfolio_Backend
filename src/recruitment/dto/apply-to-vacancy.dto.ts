import { IsOptional, IsObject, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { GuestApplicantDto } from 'src/common/registrations/guest-applicant';

export class ApplyToVacancyDto {
  @ApiPropertyOptional({
    description: 'Any extra fields required by the vacancy form',
    example: { why_join: 'I want to learn', portfolio: 'link' },
  })
  @IsOptional()
  @IsObject()
  extra_data?: Record<string, any>;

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
