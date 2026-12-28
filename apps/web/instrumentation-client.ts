// Runs in the browser before the app starts (Next.js instrumentation-client).
// Error reporting and analytics each stay off, and their SDKs are never
// downloaded, unless their key is set.
import { SENTRY_DATA_COLLECTION } from '@codequest/shared';
import { initAnalytics } from './lib/analytics';
import { publicEnv } from './lib/env';

if (publicEnv.NEXT_PUBLIC_SENTRY_DSN) {
  void import('@sentry/nextjs').then((Sentry) =>
    Sentry.init({
      dsn: publicEnv.NEXT_PUBLIC_SENTRY_DSN,
      environment: process.env.NODE_ENV,
      release: publicEnv.NEXT_PUBLIC_RELEASE,
      dataCollection: SENTRY_DATA_COLLECTION,
      tracesSampleRate: 0,
    }),
  );
}

initAnalytics();
