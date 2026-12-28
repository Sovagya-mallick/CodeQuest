import * as Sentry from '@sentry/node';
import { SENTRY_DATA_COLLECTION, type WorkerEnv } from '@codequest/shared';

/** Error reporting for failed jobs (LLD section 15). Does nothing without SENTRY_DSN. */
export function initSentry(
  env: Pick<WorkerEnv, 'SENTRY_DSN' | 'SENTRY_RELEASE' | 'NODE_ENV'>,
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
