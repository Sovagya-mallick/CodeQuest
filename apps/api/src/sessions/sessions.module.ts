import { Module } from '@nestjs/common';
import { TokensModule } from '../auth/tokens.module.js';
import { SessionsController } from './sessions.controller.js';
import { SessionsService } from './sessions.service.js';

@Module({
  imports: [TokensModule],
  controllers: [SessionsController],
  providers: [SessionsService],
})
export class SessionsModule {}
