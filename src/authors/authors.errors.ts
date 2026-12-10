import { DomainError } from '../common/errors/domain-error.js';

/**
 * Автор не найден.
 */
export class AuthorNotFoundError extends DomainError {
  readonly code = 'AUTHOR_NOT_FOUND';
  readonly httpStatus = 404;

  constructor() {
    super('Автор не найден');
  }
}

/**
 * Недостаточно прав для операции.
 */
export class AuthorForbiddenError extends DomainError {
  readonly code = 'AUTHOR_FORBIDDEN';
  readonly httpStatus = 403;

  constructor(message = 'Недостаточно прав для этого действия') {
    super(message);
  }
}

/**
 * Автор имеет книги — нельзя удалить.
 */
export class AuthorHasBooksError extends DomainError {
  readonly code = 'AUTHOR_HAS_BOOKS';
  readonly httpStatus = 409;

  constructor() {
    super('Нельзя удалить автора: у него есть книги');
  }
}