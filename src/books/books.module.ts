import { Module } from '@nestjs/common';
import { BooksController } from './books.controller.js';
import { BooksService } from './books.service.js';
import { BooksPolicy } from './books.policy.js';

@Module({
  controllers: [BooksController],
  providers: [BooksService, BooksPolicy],
  exports: [BooksService, BooksPolicy],
})
export class BooksModule {}