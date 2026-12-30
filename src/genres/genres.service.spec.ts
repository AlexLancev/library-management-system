import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GenresService } from './genres.service.js';
import { GenresPolicy } from './genres.policy.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  GenreNameAlreadyExistsError,
  GenreSlugAlreadyExistsError,
} from './genres.errors.js';
import { Prisma } from '../generated/prisma/client.js';
import { StaffRole } from '../generated/prisma/enums.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';

/**
 * Unit-тесты для GenresService.handleUniqueError.
 *
 * Ключевой сценарий: P2002 на разных unique-полях (name / slug)
 * превращается в правильную доменную ошибку.
 *
 * Prisma 7 не возвращает meta.target. Формат P2002 у нас:
 *   meta.driverAdapterError.cause.constraint.index
 * Тесты используют реальный формат из продакшн-лога.
 */

const admin: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  role: StaffRole.ADMIN,
};

/**
 * Фабрика P2002 с указанным именем constraint.
 * Повторяет реальный формат Prisma 7.
 */
function makeP2002(
  constraintName: string,
): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(
    `Unique constraint failed on the constraint: \`${constraintName}\``,
    {
      code: 'P2002',
      clientVersion: '7.10.0',
      meta: {
        driverAdapterError: {
          cause: { constraint: { index: constraintName } },
        },
      },
    },
  );
}

/**
 * Создаёт GenresService с моками PrismaService и GenresPolicy.
 * Передаём только то, что нужно для текущего теста.
 */
function makeService(overrides: {
  genreCreate?: (...args: unknown[]) => unknown;
} = {}) {
  const prisma = {
    genre: {
      create: vi.fn(
        overrides.genreCreate ?? (() => Promise.resolve({})),
      ),
    },
  } as unknown as PrismaService;

  const policy = {
    canCreate: vi.fn(),
    canRead: vi.fn(),
    canUpdate: vi.fn(),
    canDelete: vi.fn(),
    scopeFilter: vi.fn(() => ({})),
  } as unknown as GenresPolicy;

  return {
    service: new GenresService(prisma, policy),
    prisma,
    policy,
  };
}

describe('GenresService.handleUniqueError (via create)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('create: успешное создание возвращает созданный объект', async () => {
    const created = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'Фантастика',
      slug: 'fantasy',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const { service, prisma } = makeService({
      genreCreate: () => Promise.resolve(created),
    });

    const result = await service.create(
      { name: 'Фантастика', slug: 'fantasy' },
      admin,
    );

    expect(result).toEqual(created);
    expect(prisma.genre.create).toHaveBeenCalledTimes(1);
  });

  it('P2002 на genres_name_key → GenreNameAlreadyExistsError', async () => {
    const { service } = makeService({
      genreCreate: () => {
        throw makeP2002('genres_name_key');
      },
    });

    await expect(
      service.create({ name: 'Фантастика', slug: 'fantasy' }, admin),
    ).rejects.toThrow(GenreNameAlreadyExistsError);
  });

  it('P2002 на genres_slug_key → GenreSlugAlreadyExistsError', async () => {
    const { service } = makeService({
      genreCreate: () => {
        throw makeP2002('genres_slug_key');
      },
    });

    await expect(
      service.create({ name: 'Фантастика', slug: 'fantasy' }, admin),
    ).rejects.toThrow(GenreSlugAlreadyExistsError);
  });

  it('P2002 с неизвестным constraint → fallback на GenreNameAlreadyExistsError', async () => {
    const { service } = makeService({
      genreCreate: () => {
        throw makeP2002('genres_weird_key');
      },
    });

    await expect(
      service.create({ name: 'Фантастика', slug: 'fantasy' }, admin),
    ).rejects.toThrow(GenreNameAlreadyExistsError);
  });

  it('не-P2002 ошибка пробрасывается как есть', async () => {
    const customError = new Error('connection refused');
    const { service } = makeService({
      genreCreate: () => {
        throw customError;
      },
    });

    await expect(
      service.create({ name: 'Фантастика', slug: 'fantasy' }, admin),
    ).rejects.toBe(customError);
  });
});