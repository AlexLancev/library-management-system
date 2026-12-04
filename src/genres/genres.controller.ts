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
import { GenresService } from './genres.service.js';
import { CreateGenreDto } from './dto/create-genre.dto.js';
import { UpdateGenreDto } from './dto/update-genre.dto.js';
import { FindGenresDto } from './dto/find-genres.dto.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthUser } from '../auth/types/auth-user.type.js';
import type {
  GenreResponse,
  PaginatedGenresResponse,
} from './genres.types.js';

@Controller('genres')
export class GenresController {
  constructor(private readonly genresService: GenresService) {}

  @Post()
  async create(
    @Body() dto: CreateGenreDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: GenreResponse }> {
    const genre = await this.genresService.create(dto, actor);
    return { data: genre };
  }

  @Get()
  async findAll(
    @Query() dto: FindGenresDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<PaginatedGenresResponse> {
    return this.genresService.findAll(dto, actor);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: GenreResponse }> {
    const genre = await this.genresService.findOne(id, actor);
    return { data: genre };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGenreDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ data: GenreResponse }> {
    const genre = await this.genresService.update(id, dto, actor);
    return { data: genre };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    await this.genresService.remove(id, actor);
  }
}