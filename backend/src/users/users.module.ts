import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { UsersController } from './users.controller.js';

@Module({
  controllers: [UsersController],
  imports: [DatabaseModule],
  exports: [DatabaseModule],
})
export class UsersModule {}
