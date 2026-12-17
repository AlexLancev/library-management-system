import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { BooksPolicy } from './books.policy.js';
import {
  bookSelect,
  bookWithRelationsSelect,
  BookListItem,
  BookWithRelations,
  PaginatedBooksResponse,
} from './books.types.js';
import { CreateBookDto } from './dto/create-book.dto.js';
import { UpdateBookDto } from './dto/update-book.dto.js';
import { FindBooksDto } from './dto/find-books.dto.js';
import {
  BookAuthorNotFoundError,
  BookGenreNotFoundError,
  BookHasActiveLoansError,
  BookIsbnAlreadyExistsError,
  BookNotFoundError,
} from './books.errors.js';
import { Prisma } from '../generated/prisma/client.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';

/**
 * Use case: управление книгами.
 *
 * Ключевые особенности:
 *  - Book — произведение, не физический экземпляр (см. BookCopy).
 *  - M:N с Author и Genre через явные join-таблицы
 *    (BookAuthor, BookGenre). Не implicit M:N Prisma.
 *  - При создании/обновлении сначала проверяем существование
 *    всех авторов и жанров — иначе Prisma вернёт общий P2003
 *    (foreign key violation) без указания, какого именно ID нет.
 *  - availableCount / totalCount считаются отдельным запросом
 *    на всю страницу (см. countCopies) — без N+1.
 *  - Soft delete через deletedAt (на Book ссылаются BookCopy, Loan).
 *
 * Сервис не знает про HTTP: возвращает данные или бросает DomainError.
 */
@Injectable()
export class BooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: BooksPolicy,
  ) {}

  /**
   * Создать книгу.
   *
   * Шаги:
   *  1. Проверка прав (policy.canCreate).
   *  2. ensureAuthorsExist — все authorIds должны существовать.
   *  3. ensureGenresExist — все genreIds должны существовать.
   *  4. Создание Book + BookAuthor[] + BookGenre[] вложенно.
   *  5. P2002 (isbn) → BookIsbnAlreadyExistsError.
   *
   * Почему проверяем авторов/жанры ДО create:
   *  - Prisma вернёт P2003 с невнятным сообщением;
   *  - нам нужна конкретная доменная ошибка
   *    (BOOK_AUTHOR_NOT_FOUND / BOOK_GENRE_NOT_FOUND с ID).
   *
   * Почему одной транзакцией:
   *  - Prisma вложенные create выполняет атомарно при одном
   *    .create() — отдельный $transaction не нужен.
   *
   * @param dto — { title, isbn?, ..., authorIds[], genreIds[] }
   * @param actor — только ADMIN
   * @returns Book с авторами и жанрами
   * @throws BookAuthorNotFoundError (400), BookGenreNotFoundError (400),
   *         BookIsbnAlreadyExistsError (409), BookForbiddenError (403)
   */
  async create(
    dto: CreateBookDto,
    actor: AuthUser,
  ): Promise<BookWithRelations> {
    this.policy.canCreate(actor);

    await this.ensureAuthorsExist(dto.authorIds);

    await this.ensureGenresExist(dto.genreIds);

    try {
      return await this.prisma.book.create({
        data: {
          title: dto.title.trim(),
          isbn: dto.isbn?.trim() || null,
          description: dto.description?.trim() || null,
          publishedAt: dto.publishedAt ? new Date(dto.publishedAt) : null,
          language: dto.language?.trim() || 'ru',
          pages: dto.pages ?? null,
          authors: {
            create: dto.authorIds.map((authorId) => ({ authorId })),
          },
          genres: {
            create: dto.genreIds.map((genreId) => ({ genreId })),
          },
        },
        select: bookWithRelationsSelect,
      });
    } catch (e) {
      this.handleUniqueError(e);
    }
  }

  /**
   * Список книг с пагинацией и фильтрами.
   *
   * Фильтры:
   *  - search    — по title (insensitive);
   *  - language  — 'ru' / 'en' / ...;
   *  - authorId  — книги конкретного автора (M:N через some);
   *  - genreId   — книги конкретного жанра.
   *
   * availableCount и totalCount считаем одним запросом countCopies
   * для всей страницы — иначе был бы N+1.
   *
   * Сортировка — title asc + id asc (tie-breaker).
   *
   * @param dto — query-параметры
   * @param actor — любая аутентифицированная роль
   */
  async findAll(
    dto: FindBooksDto,
    actor: AuthUser,
  ): Promise<PaginatedBooksResponse> {
    this.policy.canRead(actor);

    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.BookWhereInput = {
      deletedAt: null,
      ...(dto.search && {
        title: { contains: dto.search.trim(), mode: 'insensitive' },
      }),
      ...(dto.language && { language: dto.language }),
      ...(dto.authorId && {
        authors: { some: { authorId: dto.authorId } },
      }),
      ...(dto.genreId && {
        genres: { some: { genreId: dto.genreId } },
      }),
    };

    const [books, total] = await Promise.all([
      this.prisma.book.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ title: 'asc' }, { id: 'asc' }],
        select: {
          ...bookSelect,
          authors: {
            select: {
              author: { select: { id: true, name: true } },
            },
          },
          genres: {
            select: {
              genre: { select: { id: true, name: true, slug: true } },
            },
          },
        },
      }),
      this.prisma.book.count({ where }),
    ]);

    const bookIds = books.map((b) => b.id);
    const copyCounts = await this.countCopies(bookIds);

    const data: BookListItem[] = books.map((b) => ({
      ...b,
      authors: b.authors.map((x) => x.author),
      genres: b.genres.map((x) => x.genre),
      availableCount: copyCounts.get(b.id)?.available ?? 0,
      totalCount: copyCounts.get(b.id)?.total ?? 0,
    }));

    return {
      data,
      meta: {
        total,
        page,
        limit,
        lastPage: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Найти книгу по id.
   *
   * Возвращает с авторами и жанрами (bookWithRelationsSelect).
   * Scope-фильтр здесь no-op, но структура AND сохранена
   * для единообразия.
   *
   * @throws BookNotFoundError (404)
   */
  async findOne(id: string, actor: AuthUser): Promise<BookWithRelations> {
    this.policy.canRead(actor);

    const book = await this.prisma.book.findFirst({
      where: {
        AND: [{ id, deletedAt: null }, this.policy.scopeFilter(actor)],
      },
      select: bookWithRelationsSelect,
    });

    if (!book) {
      throw new BookNotFoundError();
    }

    return book;
  }

  /**
   * Обновить книгу (частично).
   *
   * Для связей используется семантика «PUT»:
   *  - если authorIds/genreIds переданы — заменяем связи ПОЛНОСТЬЮ
   *    (deleteMany + create), а не добавляем новые;
   *  - если не переданы — не трогаем.
   *
   * Так фронт может отправить актуальный список ID, и сервер
   * приведёт связи к этому состоянию.
   *
   * @throws BookNotFoundError (404), BookAuthorNotFoundError (400),
   *         BookGenreNotFoundError (400), BookIsbnAlreadyExistsError (409)
   */
  async update(
    id: string,
    dto: UpdateBookDto,
    actor: AuthUser,
  ): Promise<BookWithRelations> {
    this.policy.canUpdate(actor);

    await this.findOne(id, actor);

    if (dto.authorIds) {
      await this.ensureAuthorsExist(dto.authorIds);
    }
    if (dto.genreIds) {
      await this.ensureGenresExist(dto.genreIds);
    }

    const data: Prisma.BookUpdateInput = {};

    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.isbn !== undefined) data.isbn = dto.isbn?.trim() || null;
    if (dto.description !== undefined)
      data.description = dto.description?.trim() || null;
    if (dto.publishedAt !== undefined)
      data.publishedAt = dto.publishedAt ? new Date(dto.publishedAt) : null;
    if (dto.language !== undefined) data.language = dto.language.trim();
    if (dto.pages !== undefined) data.pages = dto.pages ?? null;

    if (dto.authorIds) {
      data.authors = {
        deleteMany: {},
        create: dto.authorIds.map((authorId) => ({ authorId })),
      };
    }
    if (dto.genreIds) {
      data.genres = {
        deleteMany: {},
        create: dto.genreIds.map((genreId) => ({ genreId })),
      };
    }

    try {
      return await this.prisma.book.update({
        where: { id },
        data,
        select: bookWithRelationsSelect,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new BookNotFoundError();
      }
      this.handleUniqueError(e);
    }
  }

  /**
   * Soft delete книги.
   *
   * Нельзя удалить, если есть активные выдачи (status ACTIVE
   * или OVERDUE). Проверяем через count на Loan по всем копиям
   * этой книги.
   *
   * Физическое удаление запрещено: на Book ссылаются BookCopy,
   * BookAuthor, BookGenre.
   *
   * @throws BookNotFoundError (404), BookHasActiveLoansError (409)
   */
  async remove(id: string, actor: AuthUser): Promise<void> {
    this.policy.canDelete(actor);

    await this.findOne(id, actor);

    const activeLoans = await this.prisma.loan.count({
      where: {
        copy: { bookId: id },
        status: { in: ['ACTIVE', 'OVERDUE'] },
      },
    });

    if (activeLoans > 0) {
      throw new BookHasActiveLoansError();
    }
    try {
      await this.prisma.book.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new BookNotFoundError();
      }
      throw e;
    }
  }

  /**
   * Проверить, что все авторы существуют.
   *
   * Оптимизация: один `findMany` по `id IN (...)` — O(1) запросов,
   * а не N. Затем ищем первый отсутствующий ID через Set.
   *
   * @throws BookAuthorNotFoundError — с ID отсутствующего автора
   */
  private async ensureAuthorsExist(authorIds: string[]): Promise<void> {
    const found = await this.prisma.author.findMany({
      where: { id: { in: authorIds } },
      select: { id: true },
    });

    const foundIds = new Set(found.map((a) => a.id));
    const missing = authorIds.find((id) => !foundIds.has(id));
    if (missing) {
      throw new BookAuthorNotFoundError(missing);
    }
  }

  /**
   * Проверить, что все жанры существуют.
   * Логика симметрична ensureAuthorsExist.
   *
   * @throws BookGenreNotFoundError — с ID отсутствующего жанра
   */
  private async ensureGenresExist(genreIds: string[]): Promise<void> {
    const found = await this.prisma.genre.findMany({
      where: { id: { in: genreIds } },
      select: { id: true },
    });

    const foundIds = new Set(found.map((g) => g.id));
    const missing = genreIds.find((id) => !foundIds.has(id));
    if (missing) {
      throw new BookGenreNotFoundError(missing);
    }
  }

  /**
   * Посчитать копии (available / total) для списка книг.
   *
   * ОДИН запрос groupBy на всю страницу — ключевая оптимизация
   * против N+1 (иначе был бы отдельный count для каждой книги).
   *
   * Возвращает Map<bookId, { available, total }>.
   * Если у книги нет копий — её не будет в Map, вызывающий
   * код подставит 0 через `?? 0`.
   */
  private async countCopies(
    bookIds: string[],
  ): Promise<Map<string, { available: number; total: number }>> {
    const result = new Map<string, { available: number; total: number }>();

    if (bookIds.length === 0) {
      return result;
    }
    const rows = await this.prisma.bookCopy.groupBy({
      by: ['bookId', 'status'],
      where: { bookId: { in: bookIds }, deletedAt: null },
      _count: { _all: true },
    });

    for (const row of rows) {
      const current = result.get(row.bookId) ?? { available: 0, total: 0 };
      current.total += row._count._all;
      if (row.status === 'AVAILABLE') {
        current.available += row._count._all;
      }
      result.set(row.bookId, current);
    }

    return result;
  }

  /**
   * Обработка P2002 (unique violation).
   *
   * У Book одно unique-поле — isbn. Любой P2002 = дубликат isbn.
   * Если появятся другие unique-поля — расширить через
   * extractConstraintName.
   *
   * Метод никогда не возвращает управление (never) — всегда бросает.
   */
  private handleUniqueError(e: unknown): never {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === 'P2002'
    ) {
      const constraint = this.extractConstraintName(e);
      if (constraint.includes('isbn')) {
        throw new BookIsbnAlreadyExistsError();
      }
      throw new BookIsbnAlreadyExistsError();
    }
    throw e;
  }

  /**
   * Извлечь имя нарушенного constraint из ошибки Prisma P2002.
   *
   * В Prisma 7 meta.target больше не используется — вместо него
   * meta.driverAdapterError.cause.constraint.index (например,
   * "books_isbn_key"). Fallback — regex по e.message.
   *
   * См. .cursor/rules/08-prisma-p2002.mdc.
   */
  private extractConstraintName(
    e: Prisma.PrismaClientKnownRequestError,
  ): string {
    const meta = e.meta as
      | {
          driverAdapterError?: {
            cause?: { constraint?: { index?: string } };
          };
        }
      | undefined;

    const fromMeta = meta?.driverAdapterError?.cause?.constraint?.index;
    if (typeof fromMeta === 'string') return fromMeta;

    const match = e.message.match(/constraint:\s*`([^`]+)`/);
    if (match?.[1]) return match[1];

    return '';
  }
}