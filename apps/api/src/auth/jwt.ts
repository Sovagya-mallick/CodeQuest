// Minimal HS256 JSON Web Tokens for the 15-minute access token (LLD section 10.1).
// Only what CodeQuest needs: a fixed algorithm (no "alg" negotiation, so the
// "alg: none" and key-confusion attacks don't apply), constant-time signature
// check, and exp/iat/iss/aud validation.
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface AccessTokenClaims {
  sub: string;
  role: 'learner' | 'admin';
}

interface FullClaims extends AccessTokenClaims {
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

const HEADER = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
const ISSUER = 'codequest-api';
const AUDIENCE = 'codequest-web';
/** Allowed clock difference between API instances, in seconds. */
const CLOCK_SKEW_S = 30;

function sign(data: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(data).digest();
}

export function signAccessToken(
  claims: AccessTokenClaims,
  secret: string,
  ttlSeconds: number,
  now = Date.now(),
): string {
  const iat = Math.floor(now / 1000);
  const payload: FullClaims = { ...claims, iss: ISSUER, aud: AUDIENCE, iat, exp: iat + ttlSeconds };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const data = `${HEADER}.${body}`;
  return `${data}.${sign(data, secret).toString('base64url')}`;
}

/** Returns the claims of a valid, unexpired token, or null. Never throws. */
export function verifyAccessToken(
  token: string,
  secret: string,
  now = Date.now(),
): AccessTokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts as [string, string, string];
  if (header !== HEADER) return null;

  const expected = sign(`${header}.${body}`, secret);
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  let claims: Partial<FullClaims>;
  try {
    claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<FullClaims>;
  } catch {
    return null;
  }
  const nowS = Math.floor(now / 1000);
  if (
    claims.iss !== ISSUER ||
    claims.aud !== AUDIENCE ||
    typeof claims.sub !== 'string' ||
    (claims.role !== 'learner' && claims.role !== 'admin') ||
    typeof claims.exp !== 'number' ||
    typeof claims.iat !== 'number' ||
    claims.exp + CLOCK_SKEW_S <= nowS ||
    claims.iat - CLOCK_SKEW_S > nowS
  ) {
    return null;
  }
  return { sub: claims.sub, role: claims.role };
}
