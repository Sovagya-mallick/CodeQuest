import { Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@codequest/shared';
import { randomUUID } from 'node:crypto';
import { API_ENV } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { AUTH } from './auth.constants.js';
import { type AccessTokenClaims, signAccessToken, verifyAccessToken } from './jwt.js';
import { generateOpaqueToken, hashOpaqueToken } from './opaque-token.js';

export interface IssuedRefreshToken {
  token: string;
  expiresAt: Date;
}

export type RotateResult =
  | { ok: true; userId: string; refresh: IssuedRefreshToken }
  | { ok: false; reason: 'unknown' | 'expired' | 'reused' };

/**
 * Access tokens (JWT, 15 minutes) and rotating refresh tokens (opaque, 30 days).
 * Each login starts a token "family"; every refresh replaces the token with a
 * new one in the same family. Presenting an already-rotated token (outside a
 * short grace period) means it was copied, so the whole family is revoked.
 */
@Injectable()
export class TokenService {
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly prisma: PrismaService,
  ) {}

  issueAccessToken(claims: AccessTokenClaims): string {
    return signAccessToken(claims, this.env.JWT_SECRET, AUTH.accessTokenTtlSeconds);
  }

  verifyAccessToken(token: string): AccessTokenClaims | null {
    return verifyAccessToken(token, this.env.JWT_SECRET);
  }

  /** Starts a new family (a new login). */
  createRefreshToken(userId: string): Promise<IssuedRefreshToken> {
    return this.insertRefreshToken(userId, randomUUID());
  }

  async rotateRefreshToken(raw: string): Promise<RotateResult> {
    const now = new Date();
    const existing = await this.prisma.client.refreshToken.findUnique({
      where: { tokenHash: hashOpaqueToken(raw) },
    });
    if (!existing) return { ok: false, reason: 'unknown' };
    if (existing.expiresAt <= now) return { ok: false, reason: 'expired' };

    if (existing.revokedAt) {
      const withinGrace = now.getTime() - existing.revokedAt.getTime() < AUTH.refreshReuseGraceMs;
      const familyAlive = await this.prisma.client.refreshToken.count({
        where: { familyId: existing.familyId, revokedAt: null, expiresAt: { gt: now } },
      });
      if (withinGrace && familyAlive > 0) {
        // A concurrent refresh (e.g. two tabs). Issue another token in the family.
        const refresh = await this.insertRefreshToken(existing.userId, existing.familyId);
        return { ok: true, userId: existing.userId, refresh };
      }
      await this.revokeFamily(existing.familyId);
      return { ok: false, reason: 'reused' };
    }

    // Claim the token atomically, so only one of two simultaneous requests rotates it.
    const claimed = await this.prisma.client.refreshToken.updateMany({
      where: { id: existing.id, revokedAt: null },
      data: { revokedAt: now },
    });
    if (claimed.count === 0) return this.rotateRefreshToken(raw);

    const refresh = await this.insertRefreshToken(existing.userId, existing.familyId);
    return { ok: true, userId: existing.userId, refresh };
  }

  /** Logout: revokes the family the token belongs to. Unknown tokens are ignored. */
  async revokeByToken(raw: string): Promise<void> {
    const existing = await this.prisma.client.refreshToken.findUnique({
      where: { tokenHash: hashOpaqueToken(raw) },
      select: { familyId: true },
    });
    if (existing) await this.revokeFamily(existing.familyId);
  }

  /** Signs the user out everywhere (password reset, account takeover protection). */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.client.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.client.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async insertRefreshToken(userId: string, familyId: string): Promise<IssuedRefreshToken> {
    const token = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + AUTH.refreshTokenTtlMs);
    await this.prisma.client.refreshToken.create({
      data: { userId, familyId, tokenHash: hashOpaqueToken(token), expiresAt },
    });
    return { token, expiresAt };
  }
}
