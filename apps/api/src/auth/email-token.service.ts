import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { AUTH } from './auth.constants.js';
import { generateOpaqueToken, hashOpaqueToken } from './opaque-token.js';

export type EmailTokenPurpose = 'verify' | 'reset';

/** Single-use tokens sent by email for verification and password reset. */
@Injectable()
export class EmailTokenService {
  constructor(private readonly prisma: PrismaService) {}

  /** Creates a token and invalidates older unused ones for the same purpose. */
  async create(userId: string, purpose: EmailTokenPurpose): Promise<string> {
    const token = generateOpaqueToken();
    const ttl = purpose === 'verify' ? AUTH.verifyEmailTtlMs : AUTH.resetPasswordTtlMs;
    const now = new Date();
    await this.prisma.client.$transaction([
      this.prisma.client.emailToken.updateMany({
        where: { userId, purpose, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.client.emailToken.create({
        data: {
          tokenHash: hashOpaqueToken(token),
          userId,
          purpose,
          expiresAt: new Date(now.getTime() + ttl),
        },
      }),
    ]);
    return token;
  }

  /** Marks the token used and returns its user id, or null if invalid, used or expired. */
  async consume(token: string, purpose: EmailTokenPurpose): Promise<string | null> {
    const now = new Date();
    const tokenHash = hashOpaqueToken(token);
    // Conditional update, so a token can't be used twice by parallel requests.
    const { count } = await this.prisma.client.emailToken.updateMany({
      where: { tokenHash, purpose, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (count === 0) return null;
    const row = await this.prisma.client.emailToken.findUnique({
      where: { tokenHash },
      select: { userId: true },
    });
    return row?.userId ?? null;
  }
}
