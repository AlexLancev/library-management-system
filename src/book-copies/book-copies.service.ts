import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { BookCopiesPolicy } from './book-copies.policy.js';
import {
  bookCopySelect,
  BookCopyResponse,
  PaginatedBookCopiesResponse,
} from './book-copies.types.js';
import { CreateBookCopyDto } from './dto/create-book-copy.dto.js';
import { UpdateBookCopyDto } from './dto/update-book-copy.dto.js';
import { FindBookCopiesDto } from './dto/find-book-copies.dto.js';
import {
  BookCopyBarcodeAlreadyExistsError,
  BookCopyBookNotFoundError,
  BookCopyInvalidStatusTransitionError,
  BookCopyIsBorrowedError,
  BookCopyNotFoundError,
} from './book-copies.errors.js';
import { Prisma } from '../generated/prisma/client.js';
import { BookCopyStatus } from '../generated/prisma/enums.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';

/**
 * Use case: управление экземплярами книг.
 *
 * Ключевые особенности:
 *  - BookCopy — физический экземпляр (в отличие от Book — произведения).
 *  - barcode уникален → P2002 при дубликате.
 *  - status — состояние из фиксированного набора (BookCopyStatus).
 *  - Смена статуса идёт ТОЛЬКО через специальные методы
 *    (markLost, markRepair, returnFromRepair), а не через update —
 *    так каждая операция проходит свой набор проверок.
 *  - Soft delete через deletedAt: физическое удаление запрещено,
 *    на экземпляр ссылаются Loan и Reservation.
 *
 * State machine переходов:
 *   AVAILABLE ↔ REPAIR           (markRepair / returnFromRepair)
 *   AVAILABLE → LOST             (markLost)
 *   AVAILABLE ↔ BORROWED         (LoansService.create / returnLoan)
 *   RESERVED  ↔ AVAILABLE        (ReservationsService)
 *
 * Сервис не знает про HTTP: возвращает данные или бросает DomainError.
 */
@Injectable()
export class BookCopiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: BookCopiesPolicy,
  ) {}

  /**
   * Добавить экземпляр книги.
   *
   * Шаги:
   *  1. policy.canCreate — только ADMIN.
   *  2. Проверить, что книга существует и не удалена.
   *  3. Создать BookCopy со статусом AVAILABLE.
   *  4. P2002 (barcode) → BookCopyBarcodeAlreadyExistsError.
   *
   * Статус всегда AVAILABLE при создании: новый экземпляр
   * сразу доступен на полке. BORROWED/LOST/REPAIR выставляются
   * только через специальные методы.
   *
   * @param bookId — UUID книги (из URL)
   * @param dto — { barcode, location?, condition? }
   * @param actor — ADMIN
   * @throws BookCopyBookNotFoundError (400), BookCopyBarcodeAlreadyExistsError (409)
   */
  async create(
    bookId: string,
    dto: CreateBookCopyDto,
    actor: AuthUser,
  ): Promise<BookCopyResponse> {
    this.policy.canCreate(actor);

    const book = await this.prisma.book.findFirst({
      where: { id: bookId, deletedAt: null },
      select: { id: true },
    });
    if (!book) {
      throw new BookCopyBookNotFoundError();
    }

    try {
      return await this.prisma.bookCopy.create({
        data: {
          bookId,
          barcode: dto.barcode.trim(),
          location: dto.location?.trim() ?? null,
          condition: dto.condition?.trim() ?? null,
          status: BookCopyStatus.AVAILABLE,
        },
        select: bookCopySelect,
      });
    } catch (e) {
      this.handleUniqueError(e);
    }
  }

  /**
   * Список экземпляров книги с фильтром по status.
   *
   * Условия:
   *  - bookId — обязательный (из URL);
   *  - deletedAt: null — soft delete;
   *  - status? — необязательный фильтр (AVAILABLE / BORROWED / ...).
   *
   * Сортировка — barcode asc + id asc (tie-breaker).
   *
   * @param bookId — UUID книги
   * @param dto — { page?, limit?, status? }
   * @param actor — любая аутентифицированная роль
   * @throws BookCopyBookNotFoundError (400)
   */
  async findAll(
    bookId: string,
    dto: FindBookCopiesDto,
    actor: AuthUser,
  ): Promise<PaginatedBookCopiesResponse> {
    this.policy.canRead(actor);

    const book = await this.prisma.book.findFirst({
      where: { id: bookId, deletedAt: null },
      select: { id: true },
    });
    if (!book) {
      throw new BookCopyBookNotFoundError();
    }

    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.BookCopyWhereInput = {
      bookId,
      deletedAt: null,
      ...(dto.status && { status: dto.status }),
    };

    const [data, total] = await Promise.all([
      this.prisma.bookCopy.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ barcode: 'asc' }, { id: 'asc' }],
        select: bookCopySelect,
      }),
      this.prisma.bookCopy.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, lastPage: Math.ceil(total / limit) },
    };
  }

  /**
   * Найти экземпляр по id.
   *
   * Единственное место со scope-фильтром. Все остальные методы
   * (update, markLost, remove) вызывают findOne — переиспользуют
   * проверку доступа.
   *
   * @param id — UUID экземпляра
   * @param actor — любая роль
   * @throws BookCopyNotFoundError (404)
   */
  async findOne(id: string, actor: AuthUser): Promise<BookCopyResponse> {
    this.policy.canRead(actor);

    const copy = await this.prisma.bookCopy.findFirst({
      where: {
        AND: [{ id, deletedAt: null }, this.policy.scopeFilter(actor)],
      },
      select: bookCopySelect,
    });

    if (!copy) {
      throw new BookCopyNotFoundError();
    }
    return copy;
  }

  /**
   * Обновить location и condition (не status!).
   *
   * status меняется ТОЛЬКО через специальные методы — это
   * единственная гарантия, что state machine соблюдена.
   *
   * Инварианты:
   *  - Экземпляр не может быть BORROWED (нельзя менять,
   *    пока он у читателя).
   *
   * @param id — UUID
   * @param dto — { location?, condition? }
   * @param actor — ADMIN / LIBRARIAN
   * @throws BookCopyNotFoundError, BookCopyIsBorrowedError
   */
  async update(
    id: string,
    dto: UpdateBookCopyDto,
    actor: AuthUser,
  ): Promise<BookCopyResponse> {
    this.policy.canUpdate(actor);

    const copy = await this.findOne(id, actor);

    if (copy.status === BookCopyStatus.BORROWED) {
      throw new BookCopyIsBorrowedError();
    }

    const data: Prisma.BookCopyUpdateInput = {};

    if (dto.location !== undefined) {
      data.location = dto.location?.trim() ?? null;
    }
    if (dto.condition !== undefined) {
      data.condition = dto.condition?.trim() ?? null;
    }

    try {
      return await this.prisma.bookCopy.update({
        where: { id },
        data,
        select: bookCopySelect,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new BookCopyNotFoundError();
      }
      throw e;
    }
  }

  /**
   * Пометить экземпляр как потерянный.
   *
   * Разрешённые переходы: AVAILABLE → LOST.
   * Запрещено:
   *  - LOST → LOST (уже потерян);
   *  - BORROWED → LOST (нужен сначала возврат, потом LOST —
   *    иначе потерянный экземпляр останется «у читателя»).
   *
   * @throws BookCopyNotFoundError, BookCopyInvalidStatusTransitionError,
   *         BookCopyIsBorrowedError
   */
  async markLost(id: string, actor: AuthUser): Promise<BookCopyResponse> {
    this.policy.canUpdate(actor);
    const copy = await this.findOne(id, actor);

    if (copy.status === BookCopyStatus.LOST) {
      throw new BookCopyInvalidStatusTransitionError('LOST', 'LOST');
    }
    if (copy.status === BookCopyStatus.BORROWED) {
      throw new BookCopyIsBorrowedError();
    }

    return this.prisma.bookCopy.update({
      where: { id },
      data: { status: BookCopyStatus.LOST },
      select: bookCopySelect,
    });
  }

  /**
   * Отправить экземпляр в ремонт.
   *
   * Разрешённый переход: AVAILABLE → REPAIR.
   * Любое другое состояние — ошибка (нельзя отправить в ремонт
   * уже потерянный, выданный или уже находящийся в ремонте).
   *
   * @throws BookCopyNotFoundError, BookCopyInvalidStatusTransitionError
   */
  async markRepair(id: string, actor: AuthUser): Promise<BookCopyResponse> {
    this.policy.canUpdate(actor);
    const copy = await this.findOne(id, actor);

    if (copy.status !== BookCopyStatus.AVAILABLE) {
      throw new BookCopyInvalidStatusTransitionError(
        copy.status,
        'REPAIR',
      );
    }

    return this.prisma.bookCopy.update({
      where: { id },
      data: { status: BookCopyStatus.REPAIR },
      select: bookCopySelect,
    });
  }

  /**
   * Вернуть из ремонта.
   *
   * Разрешённый переход: REPAIR → AVAILABLE.
   * Проверка симметрична markRepair.
   *
   * @throws BookCopyNotFoundError, BookCopyInvalidStatusTransitionError
   */
  async returnFromRepair(
    id: string,
    actor: AuthUser,
  ): Promise<BookCopyResponse> {
    this.policy.canUpdate(actor);
    const copy = await this.findOne(id, actor);

    if (copy.status !== BookCopyStatus.REPAIR) {
      throw new BookCopyInvalidStatusTransitionError(
        copy.status,
        'AVAILABLE',
      );
    }

    return this.prisma.bookCopy.update({
      where: { id },
      data: { status: BookCopyStatus.AVAILABLE },
      select: bookCopySelect,
    });
  }

  /**
   * Soft delete экземпляра.
   *
   * Физическое удаление запрещено: на экземпляр ссылаются Loan
   * и Reservation. Soft delete — только проставляем deletedAt.
   *
   * Инвариант: нельзя удалить BORROWED (книга у читателя).
   *
   * @throws BookCopyNotFoundError, BookCopyIsBorrowedError
   */
  async remove(id: string, actor: AuthUser): Promise<void> {
    this.policy.canDelete(actor);
    const copy = await this.findOne(id, actor);

    if (copy.status === BookCopyStatus.BORROWED) {
      throw new BookCopyIsBorrowedError();
    }

    try {
      await this.prisma.bookCopy.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new BookCopyNotFoundError();
      }
      throw e;
    }
  }

  /**
   * Обработка P2002 для BookCopy.
   *
   * У BookCopy одно unique-поле — barcode. Любой P2002 = дубликат barcode.
   * Если появятся другие unique-поля — расширить через extractConstraintName.
   *
   * Метод никогда не возвращает управление (тип never) — всегда бросает.
   */
  private handleUniqueError(e: unknown): never {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === 'P2002'
    ) {
      const constraint = this.extractConstraintName(e);
      if (constraint.includes('barcode')) {
        throw new BookCopyBarcodeAlreadyExistsError();
      }
      throw new BookCopyBarcodeAlreadyExistsError();
    }
    throw e;
  }

  /**
   * Извлечь имя нарушенного constraint из ошибки Prisma P2002.
   *
   * В Prisma 7 meta.target больше не используется —
   * вместо него meta.driverAdapterError.cause.constraint.index
   * (например, "book_copies_barcode_key").
   *
   * Fallback — regex по e.message: "Unique constraint failed on
   * the constraint: `book_copies_barcode_key`".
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