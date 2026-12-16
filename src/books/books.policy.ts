import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { StaffRole } from '../generated/prisma/enums.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';
import { BookForbiddenError } from './books.errors.js';

/**
 * BooksPolicy — правила доступа к книгам.
 *
 * Книга — публичный каталог:
 *  - все аутентифицированные читают;
 *  - только ADMIN создаёт/обновляет/удаляет.
 *  - LIBRARIAN — читает (в том числе копии для выдачи).
 */
@Injectable()
export class BooksPolicy {
  canRead(_actor: AuthUser): void {
  }

  canCreate(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new BookForbiddenError('Только администратор может создавать книги');
    }
  }

  canUpdate(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new BookForbiddenError('Только администратор может обновлять книги');
    }
  }

  canDelete(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new BookForbiddenError('Только администратор может удалять книги');
    }
  }

  scopeFilter(_actor: AuthUser): Prisma.BookWhereInput {
    return {};
  }
}