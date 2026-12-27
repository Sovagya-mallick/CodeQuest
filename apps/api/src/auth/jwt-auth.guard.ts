import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { apiError } from '../common/api-error.js';
import type { AccessTokenClaims } from './jwt.js';
import { TokenService } from './token.service.js';

interface AuthedRequest extends Request {
  auth?: AccessTokenClaims;
}

/**
 * Requires `Authorization: Bearer <accessToken>`. Put it on a controller or
 * route with `@UseGuards(JwtAuthGuard)`, then read the caller with `@CurrentUser()`.
 * Only the token is checked (no database hit); services that need the user row
 * load it and treat a missing or deleted user as 401.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
    const claims = token ? this.tokens.verifyAccessToken(token) : null;
    if (!claims) {
      throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Please sign in to continue.');
    }
    req.auth = claims;
    return true;
  }
}

/** The signed-in caller's token claims (`sub` = user id, `role`). Use with JwtAuthGuard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AccessTokenClaims => {
    const claims = context.switchToHttp().getRequest<AuthedRequest>().auth;
    if (!claims) throw new Error('CurrentUser used on a route without JwtAuthGuard');
    return claims;
  },
);
