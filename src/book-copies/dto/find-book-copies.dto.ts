import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { BookCopyStatus } from '../../generated/prisma/enums.js';

/**
 * DTO для GET /books/:bookId/copies.
 */
export class FindBookCopiesDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsEnum(BookCopyStatus)
  status?: BookCopyStatus;
}