import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { GenresPolicy } from './genres.policy.js';
import {
  genreSelect,
  GenreResponse,
  PaginatedGenresResponse,
} from './genres.types.js';
import { CreateGenreDto } from './dto/create-genre.dto.js';
import { UpdateGenreDto } from './dto/update-genre.dto.js';
import { FindGenresDto } from './dto/find-genres.dto.js';
import {
  GenreHasBooksError,
  GenreNameAlreadyExistsError,
  GenreNotFoundError,
  GenreSlugAlreadyExistsError,
} from './genres.errors.js';
import { Prisma } from '../generated/prisma/client.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';

/**
 * Use case: управление жанрами.
 *
 * Особенности домена:
 *  - Genre — глобальный справочник (как Author), не привязан к филиалу.
 *  - Два unique-поля: name и slug. Поэтому при P2002 нужно различать,
 *    какое именно поле нарушено — иначе клиент не поймёт, что править.
 *  - Физическое удаление (не soft delete): нет PII и истории.
 *  - Защита от удаления: если у жанра есть книги (BookGenre M:N).
 *
 * Сервис не знает про HTTP: возвращает данные или бросает DomainError.
 */
@Injectable()
export class GenresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: GenresPolicy,
  ) {}


  /**
   * Создать жанр.
   *
   * Шаги:
   *  1. Проверка прав (policy.canCreate) — только ADMIN.
   *  2. Нормализация: name — trim, slug — trim + lowercase.
   *  3. Prisma.create.
   *  4. При P2002 — определение, name или slug нарушены,
   *     и бросок соответствующей доменной ошибки.
   *
   * @param dto — { name, slug } (оба обязательны, оба unique)
   * @param actor — ADMIN
   * @returns Genre по genreSelect
   * @throws GenreForbiddenError (403), GenreNameAlreadyExistsError (409),
   *         GenreSlugAlreadyExistsError (409)
   */
  async create(dto: CreateGenreDto, actor: AuthUser): Promise<GenreResponse> {
    this.policy.canCreate(actor);

    try {
      return await this.prisma.genre.create({
        data: {
          name: dto.name.trim(),
          slug: dto.slug.trim().toLowerCase(),
        },
        select: genreSelect,
      });
    } catch (e) {
      this.handleUniqueError(e);
    }
  }

  /**
   * Список жанров с пагинацией и поиском.
   *
   * Особенности:
   *  - offset-пагинация: справочник небольшой, нужен total для UI;
   *  - search — нечувствительный к регистру (contains + insensitive);
   *  - сортировка: name asc + id asc (tie-breaker обязателен,
   *    иначе пагинация нестабильна при одинаковых name);
   *  - Promise.all вместо $transaction — это чтение.
   *
   * @param dto — { page?, limit?, search? }
   * @param actor — любая аутентифицированная роль
   */
  async findAll(
    dto: FindGenresDto,
    actor: AuthUser,
  ): Promise<PaginatedGenresResponse> {
    this.policy.canRead(actor);

    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.GenreWhereInput = dto.search
      ? {
          name: {
            contains: dto.search.trim(),
            mode: 'insensitive',
          },
        }
      : {};

    const [data, total] = await Promise.all([
      this.prisma.genre.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: genreSelect,
      }),
      this.prisma.genre.count({ where }),
    ]);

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
   * Найти жанр по id.
   *
   * Scope-фильтр здесь no-op (жанры глобальные), но AND-обёртка
   * оставлена для единообразия с другими модулями.
   * Если завтра появятся филиалы — достаточно изменить scopeFilter.
   *
   * @param id — UUID жанра
   * @param actor — любая аутентифицированная роль
   * @throws GenreNotFoundError (404)
   */
  async findOne(id: string, actor: AuthUser): Promise<GenreResponse> {
    this.policy.canRead(actor);

    const genre = await this.prisma.genre.findFirst({
      where: {
        AND: [{ id }, this.policy.scopeFilter(actor)],
      },
      select: genreSelect,
    });

    if (!genre) {
      throw new GenreNotFoundError();
    }

    return genre;
  }

  /**
   * Обновить жанр (частичное обновление).
   *
   * Шаги:
   *  1. policy.canUpdate — только ADMIN.
   *  2. findOne — проверка существования (404, если нет).
   *  3. Сборка data только из переданных полей.
   *  4. Prisma.update.
   *  5. Обработка ошибок:
   *     - P2025 — race: жанр удалили между findOne и update.
   *     - P2002 — unique violation (name / slug).
   *
   * @throws GenreNotFoundError (404), GenreNameAlreadyExistsError (409),
   *         GenreSlugAlreadyExistsError (409)
   */
  async update(
    id: string,
    dto: UpdateGenreDto,
    actor: AuthUser,
  ): Promise<GenreResponse> {
    this.policy.canUpdate(actor);
    await this.findOne(id, actor);
    const data: Prisma.GenreUpdateInput = {};
    if (dto.name !== undefined) {
      data.name = dto.name.trim();
    }
    if (dto.slug !== undefined) {
      data.slug = dto.slug.trim().toLowerCase();
    }

    try {
      return await this.prisma.genre.update({
        where: { id },
        data,
        select: genreSelect,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new GenreNotFoundError();
      }
      this.handleUniqueError(e);
    }
  }

  /**
   * Удалить жанр (физически).
   *
   * Author — справочник без PII и без истории, поэтому soft delete
   * не нужен (в отличие от Staff, Reader). Но есть защита:
   * если у жанра есть книги — удалять нельзя (GenreHasBooksError).
   *
   * Почему проверяем вручную, а не полагаемся на P2003:
   *  - P2003 даст общее «foreign key violation»;
   *  - нам нужна понятная доменная ошибка GENRE_HAS_BOOKS для UI.
   *
   * Шаги:
   *  1. policy.canDelete — только ADMIN.
   *  2. findOne — проверка существования.
   *  3. count(bookGenre) — есть ли книги.
   *  4. Если есть — GenreHasBooksError.
   *  5. delete.
   *
   * @throws GenreNotFoundError (404), GenreHasBooksError (409),
   *         GenreForbiddenError (403)
   */
  async remove(id: string, actor: AuthUser): Promise<void> {
    this.policy.canDelete(actor);

    await this.findOne(id, actor);

    const booksCount = await this.prisma.bookGenre.count({
      where: { genreId: id },
    });

    if (booksCount > 0) {
      throw new GenreHasBooksError();
    }

    try {
      await this.prisma.genre.delete({ where: { id } });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new GenreNotFoundError();
      }
      throw e;
    }
  }

  /**
   * Обработать P2002 (unique violation) и бросить соответствующую
   * доменную ошибку.
   *
   * Применяется в create и update.
   *
   * У Genre два unique-поля (name и slug), поэтому недостаточно
   * ловить «любой P2002» — нужно различать по имени constraint.
   *
   * Тип возврата `never` — метод всегда бросает, никогда не
   * возвращает управление. Это позволяет в catch-блоке писать
   * просто `this.handleUniqueError(e)` без `return`.
   *
   * @throws GenreNameAlreadyExistsError или GenreSlugAlreadyExistsError
   */
  private handleUniqueError(e: unknown): never {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === 'P2002'
    ) {
      const constraint = this.extractConstraintName(e);
      if (constraint.includes('slug')) {
        throw new GenreSlugAlreadyExistsError();
      }
      if (constraint.includes('name')) {
        throw new GenreNameAlreadyExistsError();
      }
      throw new GenreNameAlreadyExistsError();
    }

    throw e;
  }

  /**
   * Извлечь имя нарушенного constraint из ошибки Prisma P2002.
   *
   * В Prisma 7 meta.target больше не используется — вместо него
   * meta.driverAdapterError.cause.constraint.index, например
   * "genres_name_key" или "genres_slug_key".
   *
   * Fallback — парсинг e.message:
   *   "Unique constraint failed on the constraint: `genres_slug_key`"
   *
   * См. .cursor/rules/08-prisma-p2002.mdc.
   *
   * @returns имя constraint или пустая строка, если не нашли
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
    if (typeof fromMeta === 'string') {
      return fromMeta;
    }

    const match = e.message.match(/constraint:\s*`([^`]+)`/);
    if (match?.[1]) {
      return match[1];
    }

    return '';
  }
}