// Boots the real AppModule against TEST_DATABASE_URL / TEST_REDIS_URL for
// `*.db.test.ts` files. Emails are captured instead of sent.
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { apiEnvSchema, parseEnv } from '@codequest/shared';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';
import { type EmailMessage, EmailService } from '../../src/email/email.service.js';
import { RedisService } from '../../src/redis/redis.service.js';

export const TEST_DB = process.env.TEST_DATABASE_URL;
export const TEST_REDIS = process.env.TEST_REDIS_URL;
export const hasTestServices = Boolean(TEST_DB && TEST_REDIS);

export interface DbTestApp {
  app: INestApplication;
  http: ReturnType<typeof request>;
  sent: EmailMessage[];
  resetRateLimits: (pattern?: string) => Promise<void>;
  /** Signs up a fresh learner and returns their access token. */
  signup: (overrides?: { timezone?: string }) => Promise<{ token: string; email: string }>;
}

let counter = 0;
export const uniqueEmail = () => `learner.${Date.now()}.${process.pid}.${counter++}@example.com`;

export async function createDbTestApp(): Promise<DbTestApp> {
  const env = parseEnv(apiEnvSchema, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: TEST_DB,
    REDIS_URL: TEST_REDIS,
    S3_ENDPOINT: 'http://localhost:9000',
    S3_BUCKET: 'test',
    S3_ACCESS_KEY_ID: 'test',
    S3_SECRET_ACCESS_KEY: 'test',
    JWT_SECRET: 'test-only-secret-that-is-at-least-32-chars',
    WEB_ORIGIN: 'http://localhost:3000',
    API_ORIGIN: 'http://localhost:4000',
  });
  const sent: EmailMessage[] = [];
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(env)] })
    .overrideProvider(EmailService)
    .useValue({ send: (m: EmailMessage) => (sent.push(m), Promise.resolve()) })
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app, env);
  await app.init();
  const http = request(app.getHttpServer());

  /** Clears rate-limit counters (by default all; pass a narrower pattern if needed). */
  const resetRateLimits = async (pattern = 'rl:*') => {
    const redis = await app.get(RedisService).connected();
    const keys = await redis.keys(pattern);
    if (keys.length) await redis.del(...keys);
  };

  const signup: DbTestApp['signup'] = async (overrides = {}) => {
    await resetRateLimits('rl:auth:ip:*');
    const email = uniqueEmail();
    const res = await http.post('/api/v1/auth/signup').send({
      email,
      password: 'correct horse battery',
      name: 'Test',
      timezone: 'UTC',
      ...overrides,
    });
    if (res.status !== 201)
      throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
    return { token: res.body.accessToken as string, email };
  };

  await resetRateLimits();
  return { app, http, sent, resetRateLimits, signup };
}
