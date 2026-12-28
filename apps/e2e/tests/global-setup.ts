import { Redis } from 'ioredis';

/**
 * The suite signs up a few learners per run, and the API allows 10 sign-in
 * attempts per minute per IP. Clear only those counters, so back-to-back runs
 * don't trip the limit. Uses E2E_REDIS_URL, then REDIS_URL, then the local default.
 */
export default async function globalSetup(): Promise<void> {
  const url = process.env.E2E_REDIS_URL ?? process.env.REDIS_URL ?? 'redis://localhost:6379';
  const redis = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 1 });
  try {
    await redis.connect();
    const keys = await redis.keys('rl:auth:ip:*');
    if (keys.length) await redis.del(...keys);
  } catch (error) {
    console.warn(`e2e: could not reset rate limits at ${url}: ${(error as Error).message}`);
  } finally {
    redis.disconnect();
  }
}
