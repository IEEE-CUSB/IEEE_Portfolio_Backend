import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsString,
  Length,
} from 'class-validator';

export class CreateCustomRoleDto {
  @ApiProperty({ example: 'Event Coordinator' })
  @IsString()
  @Length(3, 100)
  name!: string;

  @ApiProperty({ example: 'Creates and edits events' })
  @IsString()
  @Length(5, 500)
  description!: string;

  @ApiProperty({ example: ['event:create', 'event:update'] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  permissions!: string[];
}
