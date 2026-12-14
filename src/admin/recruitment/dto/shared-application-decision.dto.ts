import {
  Equals,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SharedApplicationDecisionDto {
  @ApiProperty({ enum: ['ACCEPTED', 'REJECTED'], example: 'ACCEPTED' })
  @IsEnum(['ACCEPTED', 'REJECTED'])
  status!: 'ACCEPTED' | 'REJECTED';

  @ApiPropertyOptional({
    description: 'Optional custom message to include in the decision email',
  })
  @IsOptional()
  @IsString()
  message?: string;

  @ApiProperty({
    description:
      'Must be true: the person confirmed they will not share the link and take responsibility for the email being sent',
    example: true,
  })
  @Equals(true, { message: 'You must accept the responsibility pledge first' })
  acknowledged!: boolean;

  @ApiProperty({
    description: 'Name typed by the person as their "signature"',
    example: 'Ahmed Fathy',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  signed_by!: string;
}
