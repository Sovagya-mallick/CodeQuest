import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  type ApiEnv,
  type AuthResponse,
  type ForgotPasswordRequest,
  forgotPasswordRequestSchema,
  isValidTimeZone,
  type LoginRequest,
  loginRequestSchema,
  type RefreshResponse,
  type ResetPasswordRequest,
  resetPasswordRequestSchema,
  type SignupRequest,
  signupRequestSchema,
  type VerifyEmailRequest,
  verifyEmailRequestSchema,
} from '@codequest/shared';
import type { CookieOptions, Request, Response } from 'express';
import { apiError } from '../common/api-error.js';
import { readCookie } from '../common/cookies.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { API_ENV } from '../config/env.js';
import { RedisService } from '../redis/redis.service.js';
import { AUTH } from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { GoogleOAuthService } from './google-oauth.service.js';
import { CurrentUser, JwtAuthGuard } from './jwt-auth.guard.js';
import type { AccessTokenClaims } from './jwt.js';
import { type IssuedRefreshToken } from './token.service.js';
import { RATE_LIMITS, RateLimitService } from '../rate-limit/rate-limit.service.js';

/** Where to send the learner after signing in when no (safe) `next` is given. */
const DEFAULT_NEXT = '/learn';

/** Only same-site relative paths, so `next` can't redirect to another site. */
export function safeNextPath(next: unknown): string {
  if (typeof next !== 'string' || next.length > 200) return DEFAULT_NEXT;
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return DEFAULT_NEXT;
  return next;
}

interface OAuthAttempt {
  codeVerifier: string;
  next: string;
  timezone: string;
}

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);
  private readonly secureCookies: boolean;

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly auth: AuthService,
    private readonly google: GoogleOAuthService,
    private readonly rateLimit: RateLimitService,
    private readonly redis: RedisService,
  ) {
    // Browsers drop Secure cookies on plain http (except localhost in some), so
    // follow the API's scheme.
    this.secureCookies = env.API_ORIGIN.startsWith('https://');
  }

  @Post('signup')
  async signup(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(signupRequestSchema)) body: SignupRequest,
  ): Promise<AuthResponse> {
    await this.rateLimit.hit(RATE_LIMITS.authPerIp, this.clientIp(req));
    const result = await this.auth.signup(body);
    this.setRefreshCookie(res, result.refresh);
    return result.body;
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(loginRequestSchema)) body: LoginRequest,
  ): Promise<AuthResponse> {
    await this.rateLimit.hit(RATE_LIMITS.authPerIp, this.clientIp(req));
    const result = await this.auth.login(body);
    this.setRefreshCookie(res, result.refresh);
    return result.body;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RefreshResponse> {
    const raw = readCookie(req, AUTH.refreshCookie);
    const result = raw ? await this.auth.refresh(raw) : null;
    if (!result) {
      this.clearRefreshCookie(res);
      throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Please sign in again.');
    }
    this.setRefreshCookie(res, result.refresh);
    return { accessToken: result.accessToken };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const raw = readCookie(req, AUTH.refreshCookie);
    if (raw) await this.auth.logout(raw);
    this.clearRefreshCookie(res);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  verifyEmail(
    @Body(new ZodValidationPipe(verifyEmailRequestSchema)) body: VerifyEmailRequest,
  ): Promise<void> {
    return this.auth.verifyEmail(body.token);
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  resendVerification(@CurrentUser() caller: AccessTokenClaims): Promise<void> {
    return this.auth.resendVerification(caller.sub);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async forgotPassword(
    @Req() req: Request,
    @Body(new ZodValidationPipe(forgotPasswordRequestSchema)) body: ForgotPasswordRequest,
  ): Promise<void> {
    await this.rateLimit.hit(RATE_LIMITS.authPerIp, this.clientIp(req));
    await this.auth.forgotPassword(body.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetPassword(
    @Req() req: Request,
    @Body(new ZodValidationPipe(resetPasswordRequestSchema)) body: ResetPasswordRequest,
  ): Promise<void> {
    await this.rateLimit.hit(RATE_LIMITS.authPerIp, this.clientIp(req));
    await this.auth.resetPassword(body.token, body.newPassword);
  }

  /** Starts Google sign-in. The web app links here: /api/v1/auth/google?next=/learn&tz=Asia/Kolkata */
  @Get('google')
  async googleStart(
    @Req() req: Request,
    @Res() res: Response,
    @Query('next') next?: string,
    @Query('tz') tz?: string,
  ): Promise<void> {
    if (!this.google.isConfigured)
      return this.toWeb(res, '/login', { error: 'google_unavailable' });
    try {
      await this.rateLimit.hit(RATE_LIMITS.authPerIp, this.clientIp(req));
    } catch {
      return this.toWeb(res, '/login', { error: 'rate_limited' });
    }

    const { state, codeVerifier } = this.google.createAttempt();
    const attempt: OAuthAttempt = {
      codeVerifier,
      next: safeNextPath(next),
      timezone: tz && isValidTimeZone(tz) ? tz : 'UTC',
    };
    try {
      const redis = await this.redis.connected();
      await redis.set(oauthKey(state), JSON.stringify(attempt), 'EX', AUTH.oauthStateTtlSeconds);
    } catch (error) {
      this.logger.error(`Could not store OAuth state: ${(error as Error).message}`);
      return this.toWeb(res, '/login', { error: 'google' });
    }
    // Binds the attempt to this browser (prevents login CSRF). Lax, because
    // Google's redirect back is a cross-site navigation.
    res.cookie(AUTH.oauthStateCookie, state, {
      ...this.baseCookie(AUTH.oauthCookiePath),
      sameSite: 'lax',
      maxAge: AUTH.oauthStateTtlSeconds * 1000,
    });
    res.redirect(HttpStatus.FOUND, this.google.authorizationUrl(state, codeVerifier));
  }

  @Get('google/callback')
  async googleCallback(
    @Req() req: Request,
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
  ): Promise<void> {
    const cookieState = readCookie(req, AUTH.oauthStateCookie);
    res.clearCookie(AUTH.oauthStateCookie, {
      ...this.baseCookie(AUTH.oauthCookiePath),
      sameSite: 'lax',
    });

    // Google sends ?error=access_denied when the learner cancels; that ends up here too.
    if (!code || !state || typeof code !== 'string' || state !== cookieState) {
      return this.toWeb(res, '/login', { error: 'google' });
    }

    try {
      const redis = await this.redis.connected();
      const stored = await redis.getdel(oauthKey(state));
      if (!stored) return this.toWeb(res, '/login', { error: 'google' });
      const attempt = JSON.parse(stored) as OAuthAttempt;

      const profile = await this.google.fetchProfile(code, attempt.codeVerifier);
      if (!profile.emailVerified) return this.toWeb(res, '/login', { error: 'google_unverified' });
      const refresh = await this.auth.googleSignIn(profile, attempt.timezone);

      this.setRefreshCookie(res, refresh);
      // The web page exchanges the cookie for an access token via /auth/refresh.
      return this.toWeb(res, '/auth/callback', { next: attempt.next });
    } catch (error) {
      this.logger.error(`Google sign-in failed: ${(error as Error).message}`);
      return this.toWeb(res, '/login', { error: 'google' });
    }
  }

  private toWeb(res: Response, path: string, params: Record<string, string>): void {
    const url = new URL(path, this.env.WEB_ORIGIN);
    url.search = new URLSearchParams(params).toString();
    res.redirect(HttpStatus.FOUND, url.toString());
  }

  private clientIp(req: Request): string {
    return req.ip ?? req.socket.remoteAddress ?? 'unknown';
  }

  private baseCookie(path: string): CookieOptions {
    return { httpOnly: true, secure: this.secureCookies, path };
  }

  private setRefreshCookie(res: Response, refresh: IssuedRefreshToken): void {
    res.cookie(AUTH.refreshCookie, refresh.token, {
      ...this.baseCookie(AUTH.refreshCookiePath),
      sameSite: 'strict',
      expires: refresh.expiresAt,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(AUTH.refreshCookie, {
      ...this.baseCookie(AUTH.refreshCookiePath),
      sameSite: 'strict',
    });
  }
}

function oauthKey(state: string): string {
  return `oauth:google:${state}`;
}
