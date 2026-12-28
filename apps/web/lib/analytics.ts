// Product analytics with PostHog (LLD section 15). Everything here is a no-op
// unless NEXT_PUBLIC_POSTHOG_KEY is set. Learners are identified by their
// internal id only: no email, no name, no autocapture, no session recordings.
import type { PostHog } from 'posthog-js';
import { publicEnv } from './env';

export type AnalyticsEvent =
  | 'signup'
  | 'onboarding_completed'
  | 'prompt_copied'
  | 'import_uploaded'
  | 'import_failed'
  | 'import_confirmed'
  | 'lesson_started'
  | 'lesson_completed'
  | 'streak_extended';

type Props = Record<string, string | number | boolean | null | string[]>;

export const analyticsEnabled = Boolean(publicEnv.NEXT_PUBLIC_POSTHOG_KEY);
/** Set once PostHog has loaded; until then (and when off) every call is a no-op. */
let posthog: PostHog | null = null;
let loading = false;

/**
 * Called once, from instrumentation-client.ts. The SDK is downloaded only when
 * a key is set, so visitors of a build without analytics never load it.
 */
export function initAnalytics(): void {
  if (!analyticsEnabled || loading || typeof window === 'undefined') return;
  loading = true;
  void import('posthog-js').then(({ default: client }) => {
    client.init(publicEnv.NEXT_PUBLIC_POSTHOG_KEY!, {
      api_host: publicEnv.NEXT_PUBLIC_POSTHOG_HOST,
      person_profiles: 'identified_only',
      capture_pageview: 'history_change',
      autocapture: false,
      disable_session_recording: true,
      respect_dnt: true,
      persistence: 'localStorage',
    });
    posthog = client;
  });
}

export function track(event: AnalyticsEvent, props?: Props): void {
  posthog?.capture(event, props);
}

/** Links events to the signed-in learner by their internal id. */
export function identify(userId: string): void {
  posthog?.identify(userId);
}

/** On logout: forget the learner on this device. */
export function resetAnalytics(): void {
  posthog?.reset();
}
