import * as Sentry from '@sentry/nestjs';
import { type ApiEnv, SENTRY_DATA_COLLECTION } from '@codequest/shared';

/**
 * Error reporting (LLD section 15). Does nothing without SENTRY_DSN. Only
 * unexpected errors are sent (the global filter reports 5xx), with no user
 * info, cookies, headers, bodies or query strings; tracing stays off.
 */
export function initSentry(
  env: Pick<ApiEnv, 'SENTRY_DSN' | 'SENTRY_RELEASE' | 'NODE_ENV'>,
): boolean {
  if (!env.SENTRY_DSN) return false;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    release: env.SENTRY_RELEASE,
    dataCollection: SENTRY_DATA_COLLECTION,
    tracesSampleRate: 0,
  });
  return true;
}

export { Sentry };
