import { Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@codequest/shared';
import { createHash, randomBytes } from 'node:crypto';
import { API_ENV } from '../config/env.js';

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string | null;
}

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

/**
 * Google sign-in with the OAuth 2.0 authorization code flow, PKCE (S256) and a
 * `state` value (LLD section 12.1). The profile comes from Google's userinfo
 * endpoint over TLS using the access token, so no ID-token signature check is needed.
 */
@Injectable()
export class GoogleOAuthService {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  get isConfigured(): boolean {
    return Boolean(this.env.GOOGLE_CLIENT_ID && this.env.GOOGLE_CLIENT_SECRET);
  }

  get redirectUri(): string {
    return new URL('/api/v1/auth/google/callback', this.env.API_ORIGIN).toString();
  }

  /** New random `state` and PKCE verifier for one sign-in attempt. */
  createAttempt(): { state: string; codeVerifier: string } {
    return {
      state: randomBytes(24).toString('base64url'),
      codeVerifier: randomBytes(48).toString('base64url'),
    };
  }

  authorizationUrl(state: string, codeVerifier: string): string {
    const url = new URL(AUTH_URL);
    url.search = new URLSearchParams({
      client_id: this.env.GOOGLE_CLIENT_ID!,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: createHash('sha256').update(codeVerifier).digest('base64url'),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return url.toString();
  }

  /** Exchanges the code for tokens, then loads the profile. Throws on any failure. */
  async fetchProfile(code: string, codeVerifier: string): Promise<GoogleProfile> {
    const tokenRes = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.env.GOOGLE_CLIENT_ID!,
        client_secret: this.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: this.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!tokenRes.ok) throw new Error(`Google token endpoint returned HTTP ${tokenRes.status}`);
    const { access_token: accessToken } = (await tokenRes.json()) as { access_token?: string };
    if (!accessToken) throw new Error('Google token response had no access_token');

    const infoRes = await fetch(USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!infoRes.ok) throw new Error(`Google userinfo returned HTTP ${infoRes.status}`);
    const info = (await infoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    if (!info.sub || !info.email) throw new Error('Google profile had no sub or email');
    return {
      sub: info.sub,
      email: info.email.toLowerCase(),
      emailVerified: info.email_verified === true,
      name: (info.name ?? info.email.split('@')[0] ?? 'Learner').slice(0, 80),
      picture: info.picture?.startsWith('https://') ? info.picture : null,
    };
  }
}
