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
import { AuthorsService } from './authors.service.js';
import { CreateAuthorDto } from './dto/create-author.dto.js';
import { UpdateAuthorDto } from './dto/update-author.dto.js';
import { FindAuthorsDto } from './dto/find-authors.dto.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';
import type {
  AuthorResponse,
  PaginatedAuthorsResponse,
} from './authors.types.js';

/**
 * Authors endpoints.
 *
 * Правило 03-service-solid: контроллер тонкий.
 */
@Controller('authors')
export class AuthorsController {
  constructor(private readonly authorsService: AuthorsService) {}

  @Post()
  async create(
    @Body() dto: CreateAuthorDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: AuthorResponse }> {
    const author = await this.authorsService.create(dto, actor);
    return { data: author };
  }

  @Get()
  async findAll(
    @Query() dto: FindAuthorsDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<PaginatedAuthorsResponse> {
    return this.authorsService.findAll(dto, actor);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: AuthorResponse }> {
    const author = await this.authorsService.findOne(id, actor);
    return { data: author };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAuthorDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: AuthorResponse }> {
    const author = await this.authorsService.update(id, dto, actor);
    return { data: author };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    await this.authorsService.remove(id, actor);
  }
}