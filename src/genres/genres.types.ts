import type { Prisma } from '../generated/prisma/client.js';

/**
 * Селект жанра — что отдаём наружу.
 */
export const genreSelect = {
  id: true,
  name: true,
  slug: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.GenreSelect;

export type GenreResponse = Prisma.GenreGetPayload<{
  select: typeof genreSelect;
}>;

/**
 * Пагинированный ответ для списка жанров.
 */
export type PaginatedGenresResponse = {
  data: GenreResponse[];
  meta: {
    total: number;
    page: number;
    limit: number;
    lastPage: number;
  };
};