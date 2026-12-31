import { Module } from '@nestjs/common';
import { BookCopiesController } from './book-copies.controller.js';
import { BookCopiesService } from './book-copies.service.js';
import { BookCopiesPolicy } from './book-copies.policy.js';

@Module({
  controllers: [BookCopiesController],
  providers: [BookCopiesService, BookCopiesPolicy],
  exports: [BookCopiesService, BookCopiesPolicy],
})
export class BookCopiesModule {}