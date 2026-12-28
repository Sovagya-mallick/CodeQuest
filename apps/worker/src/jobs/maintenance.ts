// Scheduled maintenance jobs (LLD section 11.2). Each is one idempotent SQL
// statement, so a job that runs twice (or on two workers) changes nothing more.
import type { PrismaClient } from '@codequest/db';

/**
 * `streak.rollover` (LLD 6.7): a streak whose last counted day is before
 * yesterday, in the learner's own time zone, is reset to 0. Postgres does the
 * time-zone maths per row, so no zone grouping is needed. Reading the streak
 * already hides a dead one (GET /me/stats), so this keeps the stored value honest.
 *
 * Streak freezes are not applied yet: they are bought with gems (phase 2).
 */
export async function rolloverStreaks(db: PrismaClient, now = new Date()): Promise<number> {
  return db.$executeRaw`
    UPDATE user_streaks s
       SET current = 0, updated_at = now()
      FROM users u
     WHERE u.id = s.user_id
       AND s.current > 0
       AND s.last_counted_date < ((${now.toISOString()}::timestamptz AT TIME ZONE u.timezone)::date - 1)`;
}

/** `sessions.expire`: active sessions past `expires_at` become abandoned. */
export async function expireSessions(db: PrismaClient, now = new Date()): Promise<number> {
  return db.$executeRaw`
    UPDATE sessions SET status = 'abandoned'
     WHERE status = 'active' AND expires_at < ${now.toISOString()}::timestamptz`;
}
