import { createHash, randomBytes } from 'node:crypto';

/** A random, URL-safe token (refresh tokens, email links). 32 bytes = 256 bits. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/** What the database stores instead of the raw token (LLD section 3.1). */
export function hashOpaqueToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
