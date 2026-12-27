import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { createPrismaClient, type PrismaClient } from '@codequest/db';
import type { ApiEnv } from '@codequest/shared';
import { API_ENV } from '../config/env.js';

/** Owns the single Prisma Client for this process. Use `prisma.client` to query. */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client: PrismaClient;

  constructor(@Inject(API_ENV) env: ApiEnv) {
    this.client = createPrismaClient({ databaseUrl: env.DATABASE_URL });
  }

  /** Runs `SELECT 1`; throws if the database is unreachable. */
  async ping(): Promise<void> {
    await this.client.$queryRaw`SELECT 1`;
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}
