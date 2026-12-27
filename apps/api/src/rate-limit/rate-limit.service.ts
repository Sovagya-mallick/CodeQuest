import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';

export interface RateLimitRule {
  /** Redis key prefix, e.g. "rl:login:ip". */
  name: string;
  limit: number;
  windowSeconds: number;
}

/** Limits from LLD section 10.4. */
export const RATE_LIMITS = {
  authPerIp: { name: 'rl:auth:ip', limit: 10, windowSeconds: 60 },
  loginFailuresPerEmail: { name: 'rl:login-fail:email', limit: 5, windowSeconds: 15 * 60 },
  forgotPerEmail: { name: 'rl:forgot:email', limit: 3, windowSeconds: 60 * 60 },
  resendVerifyPerUser: { name: 'rl:verify:user', limit: 3, windowSeconds: 60 * 60 },
  importsPerUser: { name: 'rl:imports:user', limit: 20, windowSeconds: 24 * 60 * 60 },
} satisfies Record<string, RateLimitRule>;

/**
 * Fixed-window counters in Redis (INCR + EXPIRE). Simple and good enough for
 * auth endpoints. If Redis is down, requests are allowed (fail open) rather than
 * locking everyone out.
 */
@Injectable()
export class RateLimitService {
  constructor(private readonly redis: RedisService) {}

  /** Counts one hit; throws 429 with Retry-After if the limit is exceeded. */
  async hit(rule: RateLimitRule, subject: string): Promise<void> {
    const count = await this.incr(rule, subject);
    if (count !== null && count > rule.limit) await this.reject(rule, subject);
  }

  /** Throws 429 if the limit is already reached, without counting a hit. */
  async check(rule: RateLimitRule, subject: string): Promise<void> {
    const count = await this.safe(() => this.redis.client.get(this.key(rule, subject)));
    if (count !== null && Number(count) >= rule.limit) await this.reject(rule, subject);
  }

  /** Counts one hit without throwing (e.g. a failed login). */
  async record(rule: RateLimitRule, subject: string): Promise<void> {
    await this.incr(rule, subject);
  }

  async reset(rule: RateLimitRule, subject: string): Promise<void> {
    await this.safe(() => this.redis.client.del(this.key(rule, subject)));
  }

  private async incr(rule: RateLimitRule, subject: string): Promise<number | null> {
    const key = this.key(rule, subject);
    return this.safe(async () => {
      const results = await this.redis.client
        .multi()
        .incr(key)
        .expire(key, rule.windowSeconds, 'NX')
        .exec();
      return Number(results?.[0]?.[1] ?? 0);
    });
  }

  private async reject(rule: RateLimitRule, subject: string): Promise<never> {
    const ttl = await this.safe(() => this.redis.client.ttl(this.key(rule, subject)));
    const retryAfter = ttl !== null && ttl > 0 ? ttl : rule.windowSeconds;
    throw new HttpException(
      {
        code: 'RATE_LIMITED',
        message: 'Too many attempts. Please wait a bit and try again.',
        details: { retryAfterSeconds: retryAfter },
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private key(rule: RateLimitRule, subject: string): string {
    return `${rule.name}:${subject}`;
  }

  private async safe<T>(fn: () => Promise<T>): Promise<T | null> {
    try {
      if (this.redis.client.status === 'wait') await this.redis.client.connect();
      return await fn();
    } catch {
      return null;
    }
  }
}
