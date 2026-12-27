import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

export * from './generated/prisma/client.js';

export interface CreatePrismaClientOptions {
  /** PostgreSQL connection string, e.g. postgresql://user:pass@host:5432/db */
  databaseUrl: string;
  /** Log SQL queries (development only). */
  logQueries?: boolean;
}

/**
 * Creates a Prisma Client that talks to PostgreSQL through the `pg` driver adapter.
 * Create one per process and reuse it; call `$disconnect()` on shutdown.
 */
export function createPrismaClient({ databaseUrl, logQueries = false }: CreatePrismaClientOptions) {
  const adapter = new PrismaPg({ connectionString: databaseUrl });
  return new PrismaClient({
    adapter,
    log: logQueries ? ['query', 'warn', 'error'] : ['warn', 'error'],
  });
}
