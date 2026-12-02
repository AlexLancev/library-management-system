import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { StaffRole } from '../generated/prisma/enums.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';
import { GenreForbiddenError } from './genres.errors.js';

/**
 * GenresPolicy — правила доступа к жанрам.
 *
 * Жанр — публичный справочник:
 * - Все аутентифицированные — читают.
 * - Только ADMIN — создаёт, обновляет, удаляет.
 */
@Injectable()
export class GenresPolicy {
  canRead(_actor: AuthUser): void {
  }

  canCreate(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new GenreForbiddenError('Только администратор может создавать жанры');
    }
  }

  canUpdate(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new GenreForbiddenError('Только администратор может обновлять жанры');
    }
  }

  canDelete(actor: AuthUser): void {
    if (actor.role !== StaffRole.ADMIN) {
      throw new GenreForbiddenError('Только администратор может удалять жанры');
    }
  }

  scopeFilter(_actor: AuthUser): Prisma.GenreWhereInput {
    return {};
  }
}