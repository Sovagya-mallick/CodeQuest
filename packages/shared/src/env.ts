// Environment variable schemas. Each app validates its environment at startup
// and refuses to start if anything is missing or invalid (LLD section 14.2).
import { z } from 'zod';

const nodeEnv = z.enum(['development', 'test', 'production']).default('development');
const logLevel = z
  .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
  .default('info');

const postgresUrl = z
  .url()
  .refine((v) => /^postgres(ql)?:\/\//.test(v), 'must be a postgresql:// URL');
const redisUrl = z.url().refine((v) => /^rediss?:\/\//.test(v), 'must be a redis:// URL');

const storage = {
  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1).default('auto'),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
};

/** An optional value where an empty string (e.g. `SENTRY_DSN=` in .env) means "not set". */
const blankToUndefined = (v: unknown) => (v === '' ? undefined : v);
const optionalUrl = z.preprocess(blankToUndefined, z.url().optional());
const optionalString = z.preprocess(blankToUndefined, z.string().min(1).optional());

const serverBase = {
  NODE_ENV: nodeEnv,
  LOG_LEVEL: logLevel,
  DATABASE_URL: postgresUrl,
  REDIS_URL: redisUrl,
  // Error reporting is off unless a DSN is set (LLD section 15).
  SENTRY_DSN: optionalUrl,
  // Release tag for Sentry, e.g. the git commit; set by the deploy.
  SENTRY_RELEASE: optionalString,
};

export const apiEnvSchema = z
  .object({
    ...serverBase,
    ...storage,
    API_PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    WEB_ORIGIN: z.url(),
    API_ORIGIN: z.url(),
    // Number of reverse proxies in front of the API (for the client IP used in
    // rate limits). 0 locally; 1 behind Railway/Render/Fly.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
    // Google sign-in is turned off unless both are set.
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    // Without a Resend key, emails are written to the API log (development only).
    RESEND_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(3).default('CodeQuest <onboarding@resend.dev>'),
  })
  .refine((env) => !env.GOOGLE_CLIENT_ID === !env.GOOGLE_CLIENT_SECRET, {
    message: 'set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither',
    path: ['GOOGLE_CLIENT_SECRET'],
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.RESEND_API_KEY, {
    message: 'required in production (verification and reset emails)',
    path: ['RESEND_API_KEY'],
  });
export type ApiEnv = z.infer<typeof apiEnvSchema>;

export const workerEnvSchema = z.object({
  ...serverBase,
  ...storage,
});
export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export const webPublicEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.url(),
  // Browser error reporting and product analytics: each is off unless set.
  NEXT_PUBLIC_SENTRY_DSN: optionalUrl,
  NEXT_PUBLIC_POSTHOG_KEY: optionalString,
  NEXT_PUBLIC_POSTHOG_HOST: z.preprocess(
    blankToUndefined,
    z.url().default('https://us.i.posthog.com'),
  ),
  NEXT_PUBLIC_RELEASE: optionalString,
});
export type WebPublicEnv = z.infer<typeof webPublicEnvSchema>;

/** Thrown when environment validation fails. The message lists every problem. */
export class EnvValidationError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid environment variables:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'EnvValidationError';
  }
}

/**
 * Validates `env` against `schema`. Empty strings are treated as missing, so
 * `FOO=` in a .env file falls back to the default or fails as "required".
 */
export function parseEnv<S extends z.ZodType>(
  schema: S,
  env: Record<string, string | undefined>,
): z.infer<S> {
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ''));
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
    );
  }
  return result.data;
}
