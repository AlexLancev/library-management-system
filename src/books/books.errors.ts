import { DomainError } from '../common/errors/domain-error.js';

/**
 * Книга не найдена.
 */
export class BookNotFoundError extends DomainError {
  readonly code = 'BOOK_NOT_FOUND';
  readonly httpStatus = 404;

  constructor() {
    super('Книга не найдена');
  }
}

/**
 * Недостаточно прав.
 */
export class BookForbiddenError extends DomainError {
  readonly code = 'BOOK_FORBIDDEN';
  readonly httpStatus = 403;

  constructor(message = 'Недостаточно прав для этого действия') {
    super(message);
  }
}

/**
 * ISBN уже занят.
 */
export class BookIsbnAlreadyExistsError extends DomainError {
  readonly code = 'BOOK_ISBN_ALREADY_EXISTS';
  readonly httpStatus = 409;

  constructor() {
    super('Книга с таким ISBN уже существует');
  }
}

/**
 * Автор не найден (при создании/обновлении книги).
 */
export class BookAuthorNotFoundError extends DomainError {
  readonly code = 'BOOK_AUTHOR_NOT_FOUND';
  readonly httpStatus = 400;

  constructor(authorId: string) {
    super('Один или несколько авторов не найдены', { authorId });
  }
}

/**
 * Жанр не найден.
 */
export class BookGenreNotFoundError extends DomainError {
  readonly code = 'BOOK_GENRE_NOT_FOUND';
  readonly httpStatus = 400;

  constructor(genreId: string) {
    super('Один или несколько жанров не найдены', { genreId });
  }
}

/**
 * У книги есть активные выдачи — нельзя удалить.
 */
export class BookHasActiveLoansError extends DomainError {
  readonly code = 'BOOK_HAS_ACTIVE_LOANS';
  readonly httpStatus = 409;

  constructor() {
    super('Нельзя удалить книгу: есть активные выдачи');
  }
}