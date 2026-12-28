import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { QUEUES, type WorkerEnv } from '@codequest/shared';
import { type Job, Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { WORKER_ENV } from '../config/env.js';
import { Sentry } from '../sentry.js';
import { PrismaService } from '../database/prisma.service.js';
import { expireSessions, rolloverStreaks } from '../jobs/maintenance.js';

/** Repeating jobs: a fixed scheduler id each, so several workers never double-schedule. */
const SCHEDULES = [
  { id: 'system-heartbeat', name: 'heartbeat', every: 60_000 },
  { id: 'streak-rollover', name: 'streak.rollover', every: 15 * 60_000 },
  { id: 'sessions-expire', name: 'sessions.expire', every: 10 * 60_000 },
] as const;

/**
 * The `system` queue: a heartbeat every minute (proves the worker, Redis and
 * scheduling work), the streak rollover and session expiry. The other scheduled
 * jobs of LLD section 11.2 (notifications, cleanups) are added here later.
 */
@Injectable()
export class SystemProcessor implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SystemProcessor.name);
  private readonly connection: Redis;
  private queue?: Queue;
  private worker?: Worker;

  constructor(
    @Inject(WORKER_ENV) env: WorkerEnv,
    private readonly prisma: PrismaService,
  ) {
    // BullMQ requires maxRetriesPerRequest: null on worker connections.
    this.connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  }

  async onApplicationBootstrap(): Promise<void> {
    this.queue = new Queue(QUEUES.system, { connection: this.connection });
    this.worker = new Worker(QUEUES.system, (job) => this.process(job), {
      connection: this.connection,
      concurrency: 1,
    });
    this.worker.on('failed', (job, error) => {
      this.logger.error(`Job ${job?.name ?? '?'} (${job?.id ?? '?'}) failed: ${error.message}`);
      Sentry.captureException(error, { tags: { job: job?.name ?? 'unknown' } });
    });

    for (const schedule of SCHEDULES) {
      await this.queue.upsertJobScheduler(
        schedule.id,
        { every: schedule.every },
        { name: schedule.name, opts: { removeOnComplete: 100, removeOnFail: 100 } },
      );
    }
    this.logger.log(`Listening on queue "${QUEUES.system}"`);
  }

  private async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case 'heartbeat':
        this.logger.debug('heartbeat');
        return { at: new Date().toISOString() };
      case 'streak.rollover': {
        const reset = await rolloverStreaks(this.prisma.client);
        if (reset) this.logger.log(`streak.rollover: reset ${reset} streak(s)`);
        return { reset };
      }
      case 'sessions.expire': {
        const expired = await expireSessions(this.prisma.client);
        if (expired) this.logger.log(`sessions.expire: abandoned ${expired} session(s)`);
        return { expired };
      }
      default:
        throw new Error(`Unknown job "${job.name}" on queue "${QUEUES.system}"`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
    await this.connection.quit();
  }
}
