import type { Prisma } from '../generated/prisma/client.js';

/**
 * Селект книги — что отдаём наружу.
 *
 * НЕ используем include для связей в этом селекте:
 * возвращаем авторов и жанры через отдельные include,
 * потому что они нужны не во всех контекстах (список / one).
 */
export const bookSelect = {
  id: true,
  title: true,
  isbn: true,
  description: true,
  publishedAt: true,
  language: true,
  pages: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BookSelect;

export type BookResponse = Prisma.BookGetPayload<{
  select: typeof bookSelect;
}>;

/**
 * Расширенный селект — с авторами и жанрами.
 * Используется в findOne и create/update.
 */
export const bookWithRelationsSelect = {
  id: true,
  title: true,
  isbn: true,
  description: true,
  publishedAt: true,
  language: true,
  pages: true,
  createdAt: true,
  updatedAt: true,
  authors: {
    select: {
      author: {
        select: { id: true, name: true },
      },
    },
  },
  genres: {
    select: {
      genre: {
        select: { id: true, name: true, slug: true },
      },
    },
  },
} satisfies Prisma.BookSelect;

export type BookWithRelations = Prisma.BookGetPayload<{
  select: typeof bookWithRelationsSelect;
}>;

/**
 * Ответ для списка книг — с краткой информацией.
 */
export type BookListItem = BookResponse & {
  authors: { id: string; name: string }[];
  genres: { id: string; name: string; slug: string }[];
  availableCount: number;
  totalCount: number;
};

export type PaginatedBooksResponse = {
  data: BookListItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    lastPage: number;
  };
};