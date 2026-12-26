import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUrl,
  IsUUID,
  Min,
  IsBoolean,
  IsOptional,
  IsArray,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { STRING_MAX_LENGTH } from 'src/constants/variables';
import { IsHumanText } from 'src/decorators/human-text.decorator';
import { VacancyQuestionDto } from 'src/admin/recruitment/dto/create-vacancy.dto';
import { EventLocationType } from 'src/events/entities/event.entity';
import { Transform, Type } from 'class-transformer';

export class CreateEventDto {
  @ApiProperty({
    description: 'Event title',
    example: 'IEEE AI Workshop',
  })
  @IsHumanText({
    minLength: 6,
    maxLength: STRING_MAX_LENGTH,
    fieldLabel: 'title',
  })
  title!: string;

  @ApiProperty({
    description: 'Event description',
    example: 'A hands-on workshop on AI fundamentals and applications.',
  })
  @IsHumanText({ minLength: 6, maxLength: 10000, fieldLabel: 'description' })
  description!: string;

  @ApiProperty({
    description: 'Event category',
    example: '6259651c-2856-4247-aa98-367ff52cf58d',
  })
  @IsUUID()
  @IsNotEmpty()
  category_id!: string;

  @ApiProperty({
    description: 'Event location',
    example: 'Main Auditorium, Building B',
  })
  @IsHumanText({
    minLength: 3,
    maxLength: STRING_MAX_LENGTH,
    fieldLabel: 'location',
  })
  location!: string;

  @ApiProperty({
    description: 'Event start time (ISO 8601)',
    example: '2026-03-15T10:00:00Z',
  })
  @IsDateString()
  start_time!: string;

  @ApiProperty({
    description: 'Event end time (ISO 8601)',
    example: '2026-03-15T12:00:00Z',
  })
  @IsDateString()
  end_time!: string;

  @ApiProperty({
    description: 'Maximum number of attendees',
    example: 100,
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  capacity!: number;

  @ApiProperty({
    description: 'Registration deadline (ISO 8601)',
    example: '2026-03-10T23:59:59Z',
  })
  @IsDateString()
  registration_deadline!: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether the event is publicly visible',
  })
  @IsBoolean()
  @IsOptional()
  is_published?: boolean;

  @ApiPropertyOptional({ type: () => [VacancyQuestionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VacancyQuestionDto)
  questions?: VacancyQuestionDto[];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requires_approval?: boolean;

  @ApiPropertyOptional({
    default: false,
    description: 'Whether registering needs an uploaded CV',
  })
  @IsOptional()
  @IsBoolean()
  requires_cv?: boolean;

  @ApiPropertyOptional({
    default: false,
    description: 'Whether non-registered users (guests) can register',
  })
  @IsOptional()
  @IsBoolean()
  allow_guest_registration?: boolean;

  @ApiPropertyOptional({
    enum: EventLocationType,
    default: EventLocationType.PHYSICAL,
  })
  @IsOptional()
  @IsEnum(EventLocationType)
  location_type?: EventLocationType;

  @ApiPropertyOptional({
    description: 'External map link for the venue',
    nullable: true,
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  )
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsUrl(
    { require_protocol: true },
    { message: 'Map link must be a valid URL starting with http:// or https://' },
  )
  map_url?: string | null;

  @ApiPropertyOptional({ description: 'Official IEEE vTools event URL' })
  @IsOptional()
  @IsUrl()
  vtools_url?: string;

  @ApiPropertyOptional({ description: 'Sub-category label' })
  @IsOptional()
  @IsString()
  sub_category?: string;

  @ApiPropertyOptional({ description: 'Reported total attendance count' })
  @IsOptional()
  @IsInt()
  @Min(0)
  attendees_count?: number;

  @ApiPropertyOptional({ description: 'Reported IEEE member attendees count' })
  @IsOptional()
  @IsInt()
  @Min(0)
  ieee_members_count?: number;

  @ApiPropertyOptional({ type: [String], description: 'Event co-sponsors' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cosponsors?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Event tags' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Hosting IEEE organizational units / societies',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hosts?: string[];
}
