// Browser-safe settings. Next.js inlines NEXT_PUBLIC_* values at build time, so
// each one must be read with its full literal name.
import { webPublicEnvSchema } from '@codequest/shared';

export const publicEnv = webPublicEnvSchema.parse({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000',
});

export const API_BASE = `${publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '')}/api/v1`;
