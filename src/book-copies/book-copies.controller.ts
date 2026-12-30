import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { BookCopiesService } from './book-copies.service.js';
import { CreateBookCopyDto } from './dto/create-book-copy.dto.js';
import { UpdateBookCopyDto } from './dto/update-book-copy.dto.js';
import { FindBookCopiesDto } from './dto/find-book-copies.dto.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';
import type {
  BookCopyResponse,
  PaginatedBookCopiesResponse,
} from './book-copies.types.js';

/**
 * BookCopies.
 *
 * Два пути:
 *  - /books/:bookId/copies — создание и список (привязано к книге).
 *  - /copies/:id — работа с конкретным экземпляром.
 *
 * Так сделано, чтобы при создании явно указывать книгу в URL,
 * а для операций над экземпляром не тащить bookId.
 */
@Controller()
export class BookCopiesController {
  constructor(private readonly copiesService: BookCopiesService) {}

  @Post('books/:bookId/copies')
  async create(
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Body() dto: CreateBookCopyDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: BookCopyResponse }> {
    const copy = await this.copiesService.create(bookId, dto, actor);
    return { data: copy };
  }

  @Get('books/:bookId/copies')
  async findAll(
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Query() dto: FindBookCopiesDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<PaginatedBookCopiesResponse> {
    return this.copiesService.findAll(bookId, dto, actor);
  }

  @Get('copies/:id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: BookCopyResponse }> {
    const copy = await this.copiesService.findOne(id, actor);
    return { data: copy };
  }

  @Patch('copies/:id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBookCopyDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: BookCopyResponse }> {
    const copy = await this.copiesService.update(id, dto, actor);
    return { data: copy };
  }

  @Post('copies/:id/lost')
  @HttpCode(HttpStatus.OK)
  async markLost(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: BookCopyResponse }> {
    const copy = await this.copiesService.markLost(id, actor);
    return { data: copy };
  }

  @Post('copies/:id/repair')
  @HttpCode(HttpStatus.OK)
  async markRepair(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: BookCopyResponse }> {
    const copy = await this.copiesService.markRepair(id, actor);
    return { data: copy };
  }

  @Post('copies/:id/return-from-repair')
  @HttpCode(HttpStatus.OK)
  async returnFromRepair(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: BookCopyResponse }> {
    const copy = await this.copiesService.returnFromRepair(id, actor);
    return { data: copy };
  }

  @Delete('copies/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    await this.copiesService.remove(id, actor);
  }
}