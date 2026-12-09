import type { Prisma } from '../generated/prisma/client.js';

/**
 * Селект автора — что отдаём наружу.
 * Author не содержит PII и секретов, но select полезен
 * для контроля возвращаемых полей и index-only scan.
 */
export const authorSelect = {
  id: true,
  name: true,
  bio: true,
  birthYear: true,
  country: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AuthorSelect;

export type AuthorResponse = Prisma.AuthorGetPayload<{
  select: typeof authorSelect;
}>;

/**
 * Пагинированный ответ для списка авторов.
 */
export type PaginatedAuthorsResponse = {
  data: AuthorResponse[];
  meta: {
    total: number;
    page: number;
    limit: number;
    lastPage: number;
  };
};