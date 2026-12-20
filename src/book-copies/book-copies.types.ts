import type { Prisma } from '../generated/prisma/client.js';

/**
 * Селект экземпляра — что отдаём наружу.
 */
export const bookCopySelect = {
  id: true,
  barcode: true,
  status: true,
  location: true,
  condition: true,
  bookId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BookCopySelect;

export type BookCopyResponse = Prisma.BookCopyGetPayload<{
  select: typeof bookCopySelect;
}>;

/**
 * Расширенный селект — с кратким book.
 */
export const bookCopyWithBookSelect = {
  id: true,
  barcode: true,
  status: true,
  location: true,
  condition: true,
  bookId: true,
  createdAt: true,
  updatedAt: true,
  book: {
    select: { id: true, title: true, isbn: true },
  },
} satisfies Prisma.BookCopySelect;

export type BookCopyWithBook = Prisma.BookCopyGetPayload<{
  select: typeof bookCopyWithBookSelect;
}>;

export type PaginatedBookCopiesResponse = {
  data: BookCopyResponse[];
  meta: {
    total: number;
    page: number;
    limit: number;
    lastPage: number;
  };
};