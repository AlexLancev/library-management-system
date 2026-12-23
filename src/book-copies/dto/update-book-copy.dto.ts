import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { BookCopyStatus } from '../../generated/prisma/enums.js';

/**
 * DTO для PATCH /copies/:id.
 * status меняется через специальные эндпоинты (lost/repair/...).
 * Здесь — только location и condition.
 */
export class UpdateBookCopyDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  location?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  condition?: string;
}