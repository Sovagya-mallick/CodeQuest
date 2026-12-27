import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { EmailTokenService } from './email-token.service.js';
import { GoogleOAuthService } from './google-oauth.service.js';
import { RateLimitService } from './rate-limit.service.js';
import { TokensModule } from './tokens.module.js';

@Module({
  imports: [TokensModule, UsersModule, EmailModule],
  controllers: [AuthController],
  providers: [AuthService, EmailTokenService, GoogleOAuthService, RateLimitService],
})
export class AuthModule {}
