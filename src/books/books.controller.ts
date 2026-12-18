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
import { BooksService } from './books.service.js';
import { CreateBookDto } from './dto/create-book.dto.js';
import { UpdateBookDto } from './dto/update-book.dto.js';
import { FindBooksDto } from './dto/find-books.dto.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';
import type {
  BookWithRelations,
  PaginatedBooksResponse,
} from './books.types.js';

@Controller('books')
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  @Post()
  async create(
    @Body() dto: CreateBookDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: BookWithRelations }> {
    const book = await this.booksService.create(dto, actor);
    return { data: book };
  }

  @Get()
  async findAll(
    @Query() dto: FindBooksDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<PaginatedBooksResponse> {
    return this.booksService.findAll(dto, actor);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: BookWithRelations }> {
    const book = await this.booksService.findOne(id, actor);
    return { data: book };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBookDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: BookWithRelations }> {
    const book = await this.booksService.update(id, dto, actor);
    return { data: book };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    await this.booksService.remove(id, actor);
  }
}