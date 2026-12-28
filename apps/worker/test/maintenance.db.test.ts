// The maintenance jobs against a real database (skipped without TEST_DATABASE_URL).
import { createPrismaClient, type PrismaClient } from '@codequest/db';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expireSessions, rolloverStreaks } from '../src/jobs/maintenance.js';

const url = process.env.TEST_DATABASE_URL;
const day = (s: string) => new Date(`${s}T00:00:00Z`);

describe.skipIf(!url)('maintenance jobs (database)', () => {
  let db: PrismaClient;
  beforeAll(() => {
    db = createPrismaClient({ databaseUrl: url! });
  });
  afterAll(async () => {
    await db?.$disconnect();
  });

  async function user(timezone: string) {
    return db.user.create({
      data: {
        id: randomUUID(),
        email: `worker.${randomUUID()}@example.com`,
        name: 'Worker test',
        timezone,
      },
    });
  }

  it('resets streaks whose last day is before yesterday in the learner’s time zone', async () => {
    // 2026-12-28 20:00 UTC = 2026-12-29 01:30 in Kolkata, still 2026-12-28 in New York.
    const now = new Date('2026-12-28T20:00:00Z');
    const kolkata = await user('Asia/Kolkata');
    const newYork = await user('America/New_York');
    const fresh = await user('UTC');
    await db.userStreak.createMany({
      data: [
        { userId: kolkata.id, current: 5, longest: 5, lastCountedDate: day('2026-12-27') },
        { userId: newYork.id, current: 3, longest: 4, lastCountedDate: day('2026-12-27') },
        { userId: fresh.id, current: 2, longest: 2, lastCountedDate: day('2026-12-28') },
      ],
    });
    await rolloverStreaks(db, now);
    const after = await db.userStreak.findMany({
      where: { userId: { in: [kolkata.id, newYork.id, fresh.id] } },
    });
    const by = new Map(after.map((s) => [s.userId, s]));
    expect(by.get(kolkata.id)).toMatchObject({ current: 0, longest: 5 }); // missed the 28th
    expect(by.get(newYork.id)).toMatchObject({ current: 3 }); // yesterday there: alive
    expect(by.get(fresh.id)).toMatchObject({ current: 2 });
    // Idempotent.
    await rolloverStreaks(db, now);
    expect((await db.userStreak.findUniqueOrThrow({ where: { userId: newYork.id } })).current).toBe(
      3,
    );
  });

  it('abandons active sessions past their expiry only', async () => {
    const u = await user('UTC');
    const path = await db.learningPath.create({
      data: {
        id: randomUUID(),
        ownerId: u.id,
        subject: 'Jobs',
        goal: 'hobby',
        level: 'beginner',
        minutesPerDay: 10,
      },
    });
    const other = await user('UTC');
    // Review sessions need no section or topic (sessions_target_check).
    const base = { pathId: path.id, kind: 'review', plan: [], startedAt: new Date() };
    const old = await db.studySession.create({
      data: { ...base, id: randomUUID(), userId: u.id, expiresAt: new Date(Date.now() - 60_000) },
    });
    const live = await db.studySession.create({
      data: {
        ...base,
        id: randomUUID(),
        userId: other.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await expireSessions(db);
    expect((await db.studySession.findUniqueOrThrow({ where: { id: old.id } })).status).toBe(
      'abandoned',
    );
    expect((await db.studySession.findUniqueOrThrow({ where: { id: live.id } })).status).toBe(
      'active',
    );
  });
});
