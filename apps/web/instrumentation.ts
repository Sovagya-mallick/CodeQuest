// Server-side error reporting for the web app (Next.js instrumentation).
// Off unless SENTRY_DSN is set in the web server's environment.
import * as Sentry from '@sentry/nextjs';
import { SENTRY_DATA_COLLECTION } from '@codequest/shared';

export function register(): void {
  if (!process.env.SENTRY_DSN) return;
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV,
    release: process.env.SENTRY_RELEASE,
    dataCollection: SENTRY_DATA_COLLECTION,
    tracesSampleRate: 0,
  });
}

export const onRequestError = Sentry.captureRequestError;
