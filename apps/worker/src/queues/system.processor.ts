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

const HEARTBEAT_SCHEDULER_ID = 'system-heartbeat';
const HEARTBEAT_EVERY_MS = 60_000;

/**
 * The `system` queue. In step 1 it only runs a heartbeat every minute, which proves
 * that the worker, Redis and job scheduling work end to end. The scheduled jobs from
 * LLD section 11.2 (streak rollover, notifications, cleanups) are added here later.
 */
@Injectable()
export class SystemProcessor implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SystemProcessor.name);
  private readonly connection: Redis;
  private queue?: Queue;
  private worker?: Worker;

  constructor(@Inject(WORKER_ENV) env: WorkerEnv) {
    // BullMQ requires maxRetriesPerRequest: null on worker connections.
    this.connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  }

  async onApplicationBootstrap(): Promise<void> {
    this.queue = new Queue(QUEUES.system, { connection: this.connection });
    this.worker = new Worker(QUEUES.system, (job) => this.process(job), {
      connection: this.connection,
      concurrency: 1,
    });
    this.worker.on('failed', (job, error) =>
      this.logger.error(`Job ${job?.name ?? '?'} (${job?.id ?? '?'}) failed: ${error.message}`),
    );

    // Idempotent: a fixed scheduler id means several worker instances never double-schedule.
    await this.queue.upsertJobScheduler(
      HEARTBEAT_SCHEDULER_ID,
      { every: HEARTBEAT_EVERY_MS },
      { name: 'heartbeat', opts: { removeOnComplete: 100, removeOnFail: 100 } },
    );
    this.logger.log(`Listening on queue "${QUEUES.system}"`);
  }

  private async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case 'heartbeat':
        this.logger.debug('heartbeat');
        return { at: new Date().toISOString() };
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
