import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthorsPolicy } from './authors.policy.js';
import {
  authorSelect,
  AuthorResponse,
  PaginatedAuthorsResponse,
} from './authors.types.js';
import { CreateAuthorDto } from './dto/create-author.dto.js';
import { UpdateAuthorDto } from './dto/update-author.dto.js';
import { FindAuthorsDto } from './dto/find-authors.dto.js';
import {
  AuthorHasBooksError,
  AuthorNotFoundError,
} from './authors.errors.js';
import { Prisma } from '../generated/prisma/client.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';

/**
 * Use case: управление авторами.
 *
 * Особенности домена:
 *  - Author — глобальный справочник, не привязан к филиалу/салону.
 *    Поэтому scope-фильтр здесь no-op (возвращает {}), но структура
 *    оставлена единой с другими модулями — на будущее.
 *  - Физическое удаление (не soft delete): у Author нет PII и истории.
 *    Но есть защита от удаления, если у автора есть книги.
 *  - M:N с Book — через явную таблицу BookAuthor.
 *
 * Сервис не знает про HTTP: возвращает данные или бросает DomainError.
 */
@Injectable()
export class AuthorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AuthorsPolicy,
  ) {}

  /**
   * Создать автора.
   *
   * Инварианты:
   *  - name обязательно (проверяется в DTO).
   *  - birthYear, если указан — в диапазоне [1000, текущий год] (DTO).
   *
   * Уникальных полей у Author нет — P2002 здесь невозможен,
   * поэтому try/catch не нужен.
   *
   * @param dto — { name, bio?, birthYear?, country? }
   * @param actor — только ADMIN (см. AuthorsPolicy.canCreate)
   * @returns созданный Author по authorSelect
   * @throws AuthorForbiddenError (403)
   */
  async create(dto: CreateAuthorDto, actor: AuthUser): Promise<AuthorResponse> {
    this.policy.canCreate(actor);

    return this.prisma.author.create({
      data: {
        name: dto.name.trim(),
        bio: dto.bio?.trim(),
        birthYear: dto.birthYear,
        country: dto.country?.trim(),
      },
      select: authorSelect,
    });
  }

  /**
   * Список авторов с пагинацией и поиском по имени.
   *
   * Особенности:
   *  - offset-пагинация: справочник небольшой, total нужен для UI;
   *  - search — нечувствительный к регистру (contains + insensitive);
   *  - сортировка по name asc + id asc — tie-breaker обязателен
   *    (правило 04-prisma-queries: без tie-breaker пагинация нестабильна);
   *
   * @param dto — { page?, limit?, search? }
   * @param actor — любая роль (см. AuthorsPolicy.canRead)
   * @returns PaginatedAuthorsResponse
   */
  async findAll(
    dto: FindAuthorsDto,
    actor: AuthUser,
  ): Promise<PaginatedAuthorsResponse> {
    this.policy.canRead(actor);

    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.AuthorWhereInput = dto.search
      ? {
          name: {
            contains: dto.search.trim(),
            mode: 'insensitive',
          },
        }
      : {};

    const [data, total] = await Promise.all([
      this.prisma.author.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: authorSelect,
      }),
      this.prisma.author.count({ where }),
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
   * Найти автора по id.
   *
   * Scope-фильтр здесь no-op (авторы глобальны), но AND-обёртка
   * оставлена для единообразия с другими модулями (Staff, Genre).
   * Если завтра появятся филиалы — достаточно изменить scopeFilter.
   *
   * @param id — UUID автора
   * @param actor — любая роль
   * @returns Author по authorSelect
   * @throws AuthorNotFoundError (404)
   */
  async findOne(id: string, actor: AuthUser): Promise<AuthorResponse> {
    this.policy.canRead(actor);

    const author = await this.prisma.author.findFirst({
      where: {
        AND: [{ id }, this.policy.scopeFilter(actor)],
      },
      select: authorSelect,
    });

    if (!author) {
      throw new AuthorNotFoundError();
    }

    return author;
  }

  /**
   * Обновить автора (частичное обновление).
   *
   * Шаги:
   *  1. policy.canUpdate — проверка прав.
   *  2. findOne — проверка существования (404 если нет).
   *  3. Сборка data только из переданных полей.
   *  4. Prisma.update.
   *  5. P2025 — если автора удалили между findOne и update.
   *
   * @throws AuthorNotFoundError (404), AuthorForbiddenError (403)
   */
  async update(
    id: string,
    dto: UpdateAuthorDto,
    actor: AuthUser,
  ): Promise<AuthorResponse> {
    this.policy.canUpdate(actor);

    await this.findOne(id, actor);

    const data: Prisma.AuthorUpdateInput = {};

    if (dto.name !== undefined) {
      data.name = dto.name.trim();
    }
    if (dto.bio !== undefined) {
      data.bio = dto.bio?.trim();
    }
    if (dto.birthYear !== undefined) {
      data.birthYear = dto.birthYear;
    }
    if (dto.country !== undefined) {
      data.country = dto.country?.trim();
    }

    try {
      return await this.prisma.author.update({
        where: { id },
        data,
        select: authorSelect,
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        throw new AuthorNotFoundError();
      }
      throw e;
    }
  }

  /**
   * Удалить автора (физически).
   *
   * Author — справочник без PII и без истории, поэтому soft delete
   * не нужен (в отличие от Staff, Reader). Но есть защита:
   * если у автора есть книги — удалять нельзя (AuthorHasBooksError).
   *
   * Почему проверяем вручную, а не полагаемся на P2003:
   *  - P2003 даст общее «foreign key violation»;
   *  - нам нужна понятная доменная ошибка AUTHOR_HAS_BOOKS для UI.
   *
   * Шаги:
   *  1. policy.canDelete — только ADMIN.
   *  2. findOne — проверка существования.
   *  3. count(bookAuthor) — есть ли книги.
   *  4. Если есть — AuthorHasBooksError.
   *  5. delete.
   *
   * @throws AuthorNotFoundError (404), AuthorHasBooksError (409),
   *         AuthorForbiddenError (403)
   */
  async remove(id: string, actor: AuthUser): Promise<void> {
    this.policy.canDelete(actor);

    await this.findOne(id, actor);

    const booksCount = await this.prisma.bookAuthor.count({
      where: { authorId: id },
    });

    if (booksCount > 0) {
      throw new AuthorHasBooksError();
    }

    try {
      await this.prisma.author.delete({ where: { id } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        throw new AuthorNotFoundError();
      }
      throw e;
    }
  }
}