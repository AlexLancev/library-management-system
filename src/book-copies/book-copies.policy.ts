import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { StaffRole } from '../generated/prisma/enums.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';
import { BookCopyForbiddenError } from './book-copies.errors.js';

/**
 * BookCopiesPolicy — правила доступа.
 *
 *  - Все аутентифицированные читают.
 *  - LIBRARIAN и ADMIN — смена статуса (markLost, repair и т.д.).
 *  - Только ADMIN — создание и удаление.
 */
@Injectable()
export class BookCopiesPolicy {
  canRead(_actor: AuthUser): void {
  }

  canCreate(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new BookCopyForbiddenError(
        'Только администратор может создавать экземпляры',
      );
    }
  }

  canUpdate(actor: AuthUser): void {
    if (
      actor.role !== StaffRole.ADMIN &&
      actor.role !== StaffRole.LIBRARIAN
    ) {
      throw new BookCopyForbiddenError(
        'Только администратор или библиотекарь могут изменять экземпляры',
      );
    }
  }

  canDelete(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new BookCopyForbiddenError(
        'Только администратор может удалять экземпляры',
      );
    }
  }

  scopeFilter(_actor: AuthUser): Prisma.BookCopyWhereInput {
    return {};
  }
}