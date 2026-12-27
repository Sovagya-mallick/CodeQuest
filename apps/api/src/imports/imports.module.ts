import { Module } from '@nestjs/common';
import { TokensModule } from '../auth/tokens.module.js';
import { RateLimitModule } from '../rate-limit/rate-limit.module.js';
import { ImportsController } from './imports.controller.js';
import { ImportsService } from './imports.service.js';

@Module({
  imports: [TokensModule, RateLimitModule],
  controllers: [ImportsController],
  providers: [ImportsService],
})
export class ImportsModule {}
