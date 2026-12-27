import { Module } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { TokenService } from './token.service.js';

/**
 * Access/refresh tokens and the guard. Separate from AuthModule so any feature
 * module can protect its routes without importing the whole auth flow.
 */
@Module({
  providers: [TokenService, JwtAuthGuard],
  exports: [TokenService, JwtAuthGuard],
})
export class TokensModule {}
