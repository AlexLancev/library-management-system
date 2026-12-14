import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/**
 * DTO для POST /books.
 *
 * authorIds — минимум 1, максимум 20, без дубликатов.
 * genreIds  — минимум 1, максимум 20, без дубликатов.
 */
export class CreateBookDto {
  @IsString()
  @MinLength(1, { message: 'Название обязательно' })
  @MaxLength(500)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  isbn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsISO8601()
  publishedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  pages?: number;

  @IsArray()
  @ArrayMinSize(1, { message: 'Нужен хотя бы один автор' })
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  authorIds!: string[];

  @IsArray()
  @ArrayMinSize(1, { message: 'Нужен хотя бы один жанр' })
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  genreIds!: string[];
}