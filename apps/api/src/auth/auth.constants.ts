/** Lifetimes and cookie names for sign-in (LLD sections 10.1 and 12.1). */
export const AUTH = {
  accessTokenTtlSeconds: 15 * 60,
  refreshTokenTtlMs: 30 * 24 * 60 * 60 * 1000,
  /**
   * A refresh token that was rotated less than this long ago can be presented
   * again without being treated as theft: two tabs refreshing at once is normal.
   */
  refreshReuseGraceMs: 30 * 1000,
  refreshCookie: 'cq_refresh',
  refreshCookiePath: '/api/v1/auth',
  oauthStateCookie: 'cq_oauth_state',
  oauthCookiePath: '/api/v1/auth/google',
  oauthStateTtlSeconds: 10 * 60,
  verifyEmailTtlMs: 24 * 60 * 60 * 1000,
  resetPasswordTtlMs: 60 * 60 * 1000,
} as const;
