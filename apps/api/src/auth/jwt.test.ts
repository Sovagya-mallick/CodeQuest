import { describe, expect, it } from 'vitest';
import { signAccessToken, verifyAccessToken } from './jwt.js';

const SECRET = 's'.repeat(32);
const claims = { sub: '0190a0a0-0000-7000-8000-000000000001', role: 'learner' as const };

describe('access tokens (HS256)', () => {
  it('round-trips claims', () => {
    expect(verifyAccessToken(signAccessToken(claims, SECRET, 900), SECRET)).toEqual(claims);
  });

  it('rejects expired tokens (after 30 s clock skew)', () => {
    const now = Date.now();
    const token = signAccessToken(claims, SECRET, 900, now);
    expect(verifyAccessToken(token, SECRET, now + 900_000 + 29_000)).not.toBeNull();
    expect(verifyAccessToken(token, SECRET, now + 900_000 + 31_000)).toBeNull();
  });

  it('rejects a wrong secret or a changed payload', () => {
    const token = signAccessToken(claims, SECRET, 900);
    expect(verifyAccessToken(token, 'x'.repeat(32))).toBeNull();
    const [h, , s] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...claims, role: 'admin' })).toString('base64url');
    expect(verifyAccessToken(`${h}.${forged}.${s}`, SECRET)).toBeNull();
  });

  it('rejects other algorithms, including "none"', () => {
    const token = signAccessToken(claims, SECRET, 900);
    const [, body] = token.split('.');
    const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    expect(verifyAccessToken(`${none}.${body}.`, SECRET)).toBeNull();
    expect(verifyAccessToken('a.b', SECRET)).toBeNull();
    expect(verifyAccessToken('', SECRET)).toBeNull();
  });
});
