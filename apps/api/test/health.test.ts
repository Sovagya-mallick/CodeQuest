import 'reflect-metadata';
import { type DynamicModule, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { HealthModule } from '../src/health/health.module.js';
import { RedisService } from '../src/redis/redis.service.js';

async function createApp(opts: { dbUp: boolean; redisUp: boolean }): Promise<INestApplication> {
  const prisma = {
    ping: vi.fn(() => (opts.dbUp ? Promise.resolve() : Promise.reject(new Error('down')))),
  };
  const redis = {
    ping: vi.fn(() => (opts.redisUp ? Promise.resolve() : Promise.reject(new Error('down')))),
  };
  // HealthModule expects PrismaService and RedisService from global modules (as in AppModule),
  // so the mocks are provided the same way.
  const infra: DynamicModule = {
    module: class MockInfraModule {},
    global: true,
    providers: [
      { provide: PrismaService, useValue: prisma },
      { provide: RedisService, useValue: redis },
    ],
    exports: [PrismaService, RedisService],
  };
  const moduleRef = await Test.createTestingModule({ imports: [infra, HealthModule] }).compile();

  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app, { WEB_ORIGIN: 'http://localhost:3000' });
  await app.init();
  return app;
}

describe('health endpoints', () => {
  let app: INestApplication | undefined;
  afterEach(async () => {
    await app?.close();
  });

  it('GET /health returns ok', async () => {
    app = await createApp({ dbUp: true, redisUp: true });
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok' });
  });

  it('GET /health/ready returns 200 when database and redis are up', async () => {
    app = await createApp({ dbUp: true, redisUp: true });
    const res = await request(app.getHttpServer()).get('/health/ready').expect(200);
    expect(res.body).toEqual({ status: 'ok', checks: { database: 'ok', redis: 'ok' } });
  });

  it('GET /health/ready returns 503 and names the failing dependency', async () => {
    app = await createApp({ dbUp: false, redisUp: true });
    const res = await request(app.getHttpServer()).get('/health/ready').expect(503);
    expect(res.body).toEqual({ status: 'error', checks: { database: 'error', redis: 'ok' } });
  });

  it('unknown routes use the standard error body', async () => {
    app = await createApp({ dbUp: true, redisUp: true });
    const res = await request(app.getHttpServer()).get('/api/v1/does-not-exist').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(typeof res.body.error.message).toBe('string');
  });
});
