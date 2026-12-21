import {
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * DTO для POST /books/:bookId/copies.
 *
 * bookId НЕ в DTO — он в URL.
 */
export class CreateBookCopyDto {
  @IsString()
  @MinLength(1, { message: 'Barcode обязателен' })
  @MaxLength(50)
  barcode!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  location?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  condition?: string;
}