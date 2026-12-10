import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { StaffRole } from '../generated/prisma/enums.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';
import { AuthorForbiddenError } from './authors.errors.js';

/**
 * AuthorsPolicy — правила доступа к авторам.
 *
 * Автор — публичный справочник:
 * - Любой аутентифицированный (ADMIN, LIBRARIAN, MANAGER) — читает.
 * - Только ADMIN — создаёт, обновляет, удаляет.
 * - Scope не нужен (автор глобальный, не привязан к филиалу).
 */
@Injectable()
export class AuthorsPolicy {
  /**
   * Может ли актор читать авторов? Все аутентифицированные — да.
   */
  canRead(_actor: AuthUser): void {}

  /**
   * Может ли актор создавать автора? Только ADMIN.
   */
  canCreate(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new AuthorForbiddenError('Только администратор может создавать авторов');
    }
  }

  /**
   * Может ли актор обновлять автора? Только ADMIN.
   */
  canUpdate(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new AuthorForbiddenError('Только администратор может обновлять авторов');
    }
  }

  /**
   * Может ли актор удалять автора? Только ADMIN.
   */
  canDelete(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new AuthorForbiddenError('Только администратор может удалять авторов');
    }
  }

  /**
   * Scope-фильтр не нужен — авторы глобальные.
   * Возвращаем пустой where.
   */
  scopeFilter(_actor: AuthUser): Prisma.AuthorWhereInput {
    return {};
  }
}