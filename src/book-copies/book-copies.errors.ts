import { DomainError } from '../common/errors/domain-error.js';

/**
 * Экземпляр не найден.
 */
export class BookCopyNotFoundError extends DomainError {
  readonly code = 'BOOK_COPY_NOT_FOUND';
  readonly httpStatus = 404;

  constructor() {
    super('Экземпляр книги не найден');
  }
}

/**
 * Недостаточно прав.
 */
export class BookCopyForbiddenError extends DomainError {
  readonly code = 'BOOK_COPY_FORBIDDEN';
  readonly httpStatus = 403;

  constructor(message = 'Недостаточно прав для этого действия') {
    super(message);
  }
}

/**
 * Barcode уже существует.
 */
export class BookCopyBarcodeAlreadyExistsError extends DomainError {
  readonly code = 'BOOK_COPY_BARCODE_ALREADY_EXISTS';
  readonly httpStatus = 409;

  constructor() {
    super('Экземпляр с таким barcode уже существует');
  }
}

/**
 * Книга для экземпляра не найдена.
 */
export class BookCopyBookNotFoundError extends DomainError {
  readonly code = 'BOOK_COPY_BOOK_NOT_FOUND';
  readonly httpStatus = 400;

  constructor() {
    super('Книга не найдена');
  }
}

/**
 * Экземпляр нельзя изменить — он выдан читателю.
 */
export class BookCopyIsBorrowedError extends DomainError {
  readonly code = 'BOOK_COPY_IS_BORROWED';
  readonly httpStatus = 409;

  constructor() {
    super('Экземпляр выдан читателю — сначала верните его');
  }
}

/**
 * Невалидный переход статуса.
 */
export class BookCopyInvalidStatusTransitionError extends DomainError {
  readonly code = 'BOOK_COPY_INVALID_STATUS_TRANSITION';
  readonly httpStatus = 409;

  constructor(from: string, to: string) {
    super(`Нельзя изменить статус с "${from}" на "${to}"`);
  }
}