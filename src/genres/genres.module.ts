import { Module } from '@nestjs/common';
import { GenresController } from './genres.controller.js';
import { GenresService } from './genres.service.js';
import { GenresPolicy } from './genres.policy.js';

@Module({
  controllers: [GenresController],
  providers: [GenresService, GenresPolicy],
  exports: [GenresService, GenresPolicy],
})
export class GenresModule {}