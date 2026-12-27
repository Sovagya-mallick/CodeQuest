import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  type ApiEnv,
  AUTH_ERROR_CODES,
  type AuthResponse,
  type LoginRequest,
  type SignupRequest,
} from '@codequest/shared';
import { Prisma, type User } from '@codequest/db';
import { apiError } from '../common/api-error.js';
import { API_ENV } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { EmailService } from '../email/email.service.js';
import { resetPasswordMessage, verifyEmailMessage } from '../email/templates.js';
import { toMe, UsersService } from '../users/users.service.js';
import { EmailTokenService } from './email-token.service.js';
import type { GoogleProfile } from './google-oauth.service.js';
import { getDummyHash, hashPassword, needsRehash, verifyPassword } from './password.js';
import { RATE_LIMITS, RateLimitService } from '../rate-limit/rate-limit.service.js';
import { type IssuedRefreshToken, TokenService } from './token.service.js';

export interface SignInResult {
  body: AuthResponse;
  refresh: IssuedRefreshToken;
}

const invalidCredentials = () =>
  apiError(
    HttpStatus.UNAUTHORIZED,
    AUTH_ERROR_CODES.invalidCredentials,
    'That email and password combination is not right.',
  );

const invalidToken = () =>
  apiError(
    HttpStatus.BAD_REQUEST,
    AUTH_ERROR_CODES.invalidToken,
    'This link is invalid or has expired. Please request a new one.',
  );

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly tokens: TokenService,
    private readonly emailTokens: EmailTokenService,
    private readonly email: EmailService,
    private readonly rateLimit: RateLimitService,
  ) {}

  async signup(input: SignupRequest): Promise<SignInResult> {
    const existing = await this.prisma.client.user.findUnique({ where: { email: input.email } });
    if (existing) throw this.emailInUse();

    const passwordHash = await hashPassword(input.password);
    let user: User;
    try {
      user = await this.prisma.client.user.create({
        data: {
          email: input.email,
          passwordHash,
          name: input.name,
          timezone: input.timezone,
          timezoneChangedAt: null,
        },
      });
    } catch (error) {
      // Two signups with the same email at the same moment.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw this.emailInUse();
      }
      throw error;
    }

    await this.sendVerificationEmail(user);
    return this.signIn(user);
  }

  async login(input: LoginRequest): Promise<SignInResult> {
    await this.rateLimit.check(RATE_LIMITS.loginFailuresPerEmail, input.email);

    const user = await this.users.findActiveByEmail(input.email);
    // Always run one hash check, so response time doesn't reveal whether the email exists.
    const ok = await verifyPassword(user?.passwordHash ?? (await getDummyHash()), input.password);
    if (!user?.passwordHash || !ok) {
      await this.rateLimit.record(RATE_LIMITS.loginFailuresPerEmail, input.email);
      throw invalidCredentials();
    }
    await this.rateLimit.reset(RATE_LIMITS.loginFailuresPerEmail, input.email);

    if (needsRehash(user.passwordHash)) {
      await this.prisma.client.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(input.password) },
      });
    }
    return this.signIn(user);
  }

  /** Returns a new access token and rotated refresh token, or null if the cookie is not valid. */
  async refresh(
    rawRefreshToken: string,
  ): Promise<{ accessToken: string; refresh: IssuedRefreshToken } | null> {
    const result = await this.tokens.rotateRefreshToken(rawRefreshToken);
    if (!result.ok) {
      if (result.reason === 'reused') {
        this.logger.warn('Refresh token reuse detected; token family revoked');
      }
      return null;
    }
    const user = await this.users.findActiveById(result.userId);
    if (!user) return null;
    return { accessToken: this.accessTokenFor(user), refresh: result.refresh };
  }

  logout(rawRefreshToken: string): Promise<void> {
    return this.tokens.revokeByToken(rawRefreshToken);
  }

  async verifyEmail(token: string): Promise<void> {
    const userId = await this.emailTokens.consume(token, 'verify');
    if (!userId) throw invalidToken();
    await this.prisma.client.user.updateMany({
      where: { id: userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: new Date() },
    });
  }

  async resendVerification(userId: string): Promise<void> {
    await this.rateLimit.hit(RATE_LIMITS.resendVerifyPerUser, userId);
    const user = await this.users.findActiveById(userId);
    if (user && !user.emailVerifiedAt) await this.sendVerificationEmail(user);
  }

  /** Always succeeds from the caller's point of view (doesn't reveal which emails exist). */
  async forgotPassword(email: string): Promise<void> {
    await this.rateLimit.hit(RATE_LIMITS.forgotPerEmail, email);
    const user = await this.users.findActiveByEmail(email);
    if (!user) return;
    const token = await this.emailTokens.create(user.id, 'reset');
    const url = this.webUrl('/reset-password', { token });
    await this.sendSafely(resetPasswordMessage(user.email, user.name, url));
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const userId = await this.emailTokens.consume(token, 'reset');
    if (!userId) throw invalidToken();
    const user = await this.users.findActiveById(userId);
    if (!user) throw invalidToken();
    await this.prisma.client.user.update({
      where: { id: userId },
      data: {
        passwordHash: await hashPassword(newPassword),
        // Opening the emailed link proves the learner owns the address.
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
      },
    });
    await this.tokens.revokeAllForUser(userId);
  }

  /**
   * Signs in with a Google profile. Links to an existing account with the same
   * email only when Google says the email is verified (LLD section 12.1).
   */
  async googleSignIn(profile: GoogleProfile, timezone: string): Promise<IssuedRefreshToken> {
    if (!profile.emailVerified) throw new Error('Google email is not verified');

    const linked = await this.prisma.client.oauthAccount.findUnique({
      where: { provider_providerUserId: { provider: 'google', providerUserId: profile.sub } },
      include: { user: true },
    });
    if (linked) {
      if (linked.user.deletedAt) throw new Error('Account is deleted');
      return this.tokens.createRefreshToken(linked.user.id);
    }

    const byEmail = await this.prisma.client.user.findUnique({ where: { email: profile.email } });
    if (byEmail) {
      if (byEmail.deletedAt) throw new Error('Account is deleted');
      const wasVerified = byEmail.emailVerifiedAt !== null;
      await this.prisma.client.$transaction([
        this.prisma.client.oauthAccount.create({
          data: { provider: 'google', providerUserId: profile.sub, userId: byEmail.id },
        }),
        this.prisma.client.user.update({
          where: { id: byEmail.id },
          data: {
            emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date(),
            avatarUrl: byEmail.avatarUrl ?? profile.picture,
            // Someone signed up with this address but never proved they own it,
            // and the real owner just did through Google. Drop that password so
            // whoever set it can't get in.
            ...(wasVerified ? {} : { passwordHash: null }),
          },
        }),
      ]);
      if (!wasVerified) await this.tokens.revokeAllForUser(byEmail.id);
      return this.tokens.createRefreshToken(byEmail.id);
    }

    const user = await this.prisma.client.user.create({
      data: {
        email: profile.email,
        emailVerifiedAt: new Date(),
        name: profile.name,
        avatarUrl: profile.picture,
        timezone,
        oauthAccounts: { create: { provider: 'google', providerUserId: profile.sub } },
      },
    });
    return this.tokens.createRefreshToken(user.id);
  }

  private async signIn(user: User): Promise<SignInResult> {
    const refresh = await this.tokens.createRefreshToken(user.id);
    return { body: { accessToken: this.accessTokenFor(user), user: toMe(user) }, refresh };
  }

  private accessTokenFor(user: User): string {
    return this.tokens.issueAccessToken({
      sub: user.id,
      role: user.role === 'admin' ? 'admin' : 'learner',
    });
  }

  private async sendVerificationEmail(user: User): Promise<void> {
    const token = await this.emailTokens.create(user.id, 'verify');
    const url = this.webUrl('/verify-email', { token });
    await this.sendSafely(verifyEmailMessage(user.email, user.name, url));
  }

  /** Email failures are logged, not shown: signup still succeeds and the learner can resend. */
  private async sendSafely(message: Parameters<EmailService['send']>[0]): Promise<void> {
    try {
      await this.email.send(message);
    } catch (error) {
      this.logger.error(`Could not send "${message.subject}": ${(error as Error).message}`);
    }
  }

  private webUrl(path: string, params: Record<string, string>): string {
    const url = new URL(path, this.env.WEB_ORIGIN);
    // Token in the fragment, so it isn't sent to servers or written to access logs.
    url.hash = new URLSearchParams(params).toString();
    return url.toString();
  }

  private emailInUse() {
    return apiError(
      HttpStatus.CONFLICT,
      AUTH_ERROR_CODES.emailInUse,
      'An account with this email already exists. Try logging in or resetting your password.',
    );
  }
}
