import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import type { ApiEnv } from '@codequest/shared';
import { Redis } from 'ioredis';
import { API_ENV } from '../config/env.js';

/** Owns the shared Redis connection (cache, rate limits, idempotency keys). */
@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;

  constructor(@Inject(API_ENV) env: ApiEnv) {
    this.client = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });
  }

  /** The client, connected on first use. */
  async connected(): Promise<Redis> {
    if (this.client.status === 'wait') await this.client.connect();
    return this.client;
  }

  /** Sends PING; throws if Redis is unreachable. */
  async ping(): Promise<void> {
    await (await this.connected()).ping();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status !== 'end' && this.client.status !== 'wait') await this.client.quit();
  }
}
