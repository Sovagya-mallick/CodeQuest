import { describe, expect, it } from 'vitest';
import { EnvValidationError, apiEnvSchema, parseEnv, workerEnvSchema } from './env.js';

const validApiEnv = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_BUCKET: 'uploads',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
  JWT_SECRET: 'x'.repeat(32),
  WEB_ORIGIN: 'http://localhost:3000',
  API_ORIGIN: 'http://localhost:4000',
};

describe('parseEnv', () => {
  it('applies defaults and coerces numbers', () => {
    const env = parseEnv(apiEnvSchema, { ...validApiEnv, API_PORT: '4100' });
    expect(env.API_PORT).toBe(4100);
    expect(env.NODE_ENV).toBe('development');
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.S3_REGION).toBe('auto');
  });

  it('treats empty strings as missing', () => {
    const env = parseEnv(apiEnvSchema, { ...validApiEnv, API_PORT: '', LOG_LEVEL: '' });
    expect(env.API_PORT).toBe(4000);
    expect(env.LOG_LEVEL).toBe('info');
  });

  it('lists every problem at once', () => {
    try {
      parseEnv(apiEnvSchema, { ...validApiEnv, JWT_SECRET: 'short', DATABASE_URL: undefined });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      const problems = (error as EnvValidationError).problems.join('\n');
      expect(problems).toContain('JWT_SECRET');
      expect(problems).toContain('DATABASE_URL');
    }
  });

  it('rejects non-postgres database URLs', () => {
    expect(() =>
      parseEnv(workerEnvSchema, { ...validApiEnv, DATABASE_URL: 'mysql://localhost/db' }),
    ).toThrow(/postgresql/);
  });

  it('requires both Google credentials or neither', () => {
    expect(() => parseEnv(apiEnvSchema, { ...validApiEnv, GOOGLE_CLIENT_ID: 'id' })).toThrow(
      /GOOGLE_CLIENT_SECRET/,
    );
    const env = parseEnv(apiEnvSchema, {
      ...validApiEnv,
      GOOGLE_CLIENT_ID: 'id',
      GOOGLE_CLIENT_SECRET: 'secret',
    });
    expect(env.GOOGLE_CLIENT_ID).toBe('id');
  });

  it('requires an email API key in production', () => {
    expect(() => parseEnv(apiEnvSchema, { ...validApiEnv, NODE_ENV: 'production' })).toThrow(
      /RESEND_API_KEY/,
    );
  });
});

describe('observability settings', () => {
  it('treats empty strings as unset and defaults the PostHog host', async () => {
    const { webPublicEnvSchema } = await import('./env.js');
    const env = webPublicEnvSchema.parse({
      NEXT_PUBLIC_API_URL: 'http://localhost:4000',
      NEXT_PUBLIC_SENTRY_DSN: '',
      NEXT_PUBLIC_POSTHOG_KEY: '',
    });
    expect(env.NEXT_PUBLIC_SENTRY_DSN).toBeUndefined();
    expect(env.NEXT_PUBLIC_POSTHOG_KEY).toBeUndefined();
    expect(env.NEXT_PUBLIC_POSTHOG_HOST).toBe('https://us.i.posthog.com');
    expect(() =>
      webPublicEnvSchema.parse({
        NEXT_PUBLIC_API_URL: 'http://localhost:4000',
        NEXT_PUBLIC_SENTRY_DSN: 'nope',
      }),
    ).toThrow();
  });
});
