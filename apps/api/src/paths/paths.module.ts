import { Module } from '@nestjs/common';
import { TokensModule } from '../auth/tokens.module.js';
import { UsersModule } from '../users/users.module.js';
import { PathsController } from './paths.controller.js';
import { PathsService } from './paths.service.js';

@Module({
  imports: [TokensModule, UsersModule],
  controllers: [PathsController],
  providers: [PathsService],
  exports: [PathsService],
})
export class PathsModule {}
