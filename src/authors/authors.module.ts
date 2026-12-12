import { Module } from '@nestjs/common';
import { AuthorsController } from './authors.controller.js';
import { AuthorsService } from './authors.service.js';
import { AuthorsPolicy } from './authors.policy.js';

@Module({
  controllers: [AuthorsController],
  providers: [AuthorsService, AuthorsPolicy],
  exports: [AuthorsService, AuthorsPolicy],
})
export class AuthorsModule {}