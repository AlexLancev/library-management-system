import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * DTO для GET /books.
 *
 * Фильтры:
 *  - search — по title (insensitive).
 *  - authorId — книги автора.
 *  - genreId — книги жанра.
 *  - language — ru / en / …
 *  - available — только с доступными копиями (будущий фильтр).
 */
export class FindBooksDto {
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
  @IsString()
  @MaxLength(500)
  search?: string;

  @IsOptional()
  @IsUUID('4')
  authorId?: string;

  @IsOptional()
  @IsUUID('4')
  genreId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;
}