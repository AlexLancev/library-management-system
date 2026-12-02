import { DomainError } from '../common/errors/domain-error.js';

/**
 * Жанр не найден.
 */
export class GenreNotFoundError extends DomainError {
  readonly code = 'GENRE_NOT_FOUND';
  readonly httpStatus = 404;

  constructor() {
    super('Жанр не найден');
  }
}

/**
 * Недостаточно прав.
 */
export class GenreForbiddenError extends DomainError {
  readonly code = 'GENRE_FORBIDDEN';
  readonly httpStatus = 403;

  constructor(message = 'Недостаточно прав для этого действия') {
    super(message);
  }
}

/**
 * Жанр с таким именем уже существует.
 */
export class GenreNameAlreadyExistsError extends DomainError {
  readonly code = 'GENRE_NAME_ALREADY_EXISTS';
  readonly httpStatus = 409;

  constructor() {
    super('Жанр с таким названием уже существует');
  }
}

/**
 * Жанр с таким slug уже существует.
 */
export class GenreSlugAlreadyExistsError extends DomainError {
  readonly code = 'GENRE_SLUG_ALREADY_EXISTS';
  readonly httpStatus = 409;

  constructor() {
    super('Жанр с таким slug уже существует');
  }
}

/**
 * У жанра есть книги — нельзя удалить.
 */
export class GenreHasBooksError extends DomainError {
  readonly code = 'GENRE_HAS_BOOKS';
  readonly httpStatus = 409;

  constructor() {
    super('Нельзя удалить жанр: у него есть книги');
  }
}