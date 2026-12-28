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
  // The pg adapter sends JS Dates as UTC wall-clock time without an offset, so
  // Postgres reads them in the session time zone. Pin every session to UTC, or
  // a server in another zone (a local install in Asia/Kolkata) stores every
  // timestamp the app writes shifted by the zone's offset.
  const adapter = new PrismaPg({ connectionString: databaseUrl, options: '-c TimeZone=UTC' });
  return new PrismaClient({
    adapter,
    log: logQueries ? ['query', 'warn', 'error'] : ['warn', 'error'],
  });
}
