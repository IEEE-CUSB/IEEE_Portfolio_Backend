import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional } from 'class-validator';

export class SubmitAnswersDto {
  @ApiPropertyOptional({ example: { '<question-uuid>': 'My answer' } })
  @IsOptional()
  @IsObject()
  answers?: Record<string, any>;
}
