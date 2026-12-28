import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type ActivityQuery,
  type ActivityResponse,
  type CompletionResult,
  daysBetween,
  localDateString,
  MAX_ACTIVITY_DAYS,
  type MeStats,
  type SessionKind,
  sessionXp,
  streakAfterActivity,
  visibleStreak,
} from '@codequest/shared';
import type { Prisma } from '@codequest/db';
import { apiError } from '../common/api-error.js';
import { uuid7 } from '../common/uuid7.js';
import { PrismaService } from '../database/prisma.service.js';

type Tx = Prisma.TransactionClient;
type Rewards = Pick<CompletionResult, 'xp' | 'streak' | 'dailyGoal'>;

/** `@db.Date` columns travel as UTC midnight. */
const toDbDate = (day: string) => new Date(`${day}T00:00:00Z`);
const fromDbDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

/** XP, daily activity, daily goal and streaks (LLD sections 6.6 and 6.7). */
@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Pays a completed session's XP inside the completion transaction. The caller
   * holds the user row lock, so streak and daily-goal updates never race.
   * `day` is the local date the session started on.
   */
  async award(
    tx: Tx,
    userId: string,
    session: { id: string; kind: SessionKind },
    score: number,
    day: string,
  ): Promise<Rewards> {
    const xp = sessionXp(session.kind, score);
    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: { dailyGoalXp: true },
    });
    const streakRow = await tx.userStreak.findUnique({ where: { userId } });
    const before = {
      current: streakRow?.current ?? 0,
      longest: streakRow?.longest ?? 0,
      lastCountedDate: fromDbDate(streakRow?.lastCountedDate),
    };

    // The unique (source, source_id) makes double payment impossible.
    const { count } = await tx.xpEvent.createMany({
      data: [
        {
          id: uuid7(),
          userId,
          source: session.kind,
          sourceId: session.id,
          amount: xp.total,
          localDate: toDbDate(day),
        },
      ],
      skipDuplicates: true,
    });
    if (!count) {
      const today = await tx.dailyActivity.findUnique({
        where: { userId_localDate: { userId, localDate: toDbDate(day) } },
      });
      return {
        xp,
        streak: { current: before.current, longest: before.longest, extended: false },
        dailyGoal: { xp: today?.xp ?? 0, goal: user.dailyGoalXp, metNow: false },
      };
    }

    await tx.user.update({ where: { id: userId }, data: { totalXp: { increment: xp.total } } });
    const [activity] = await tx.$queryRaw<Array<{ xp: number; goal_met: boolean }>>`
      INSERT INTO daily_activity (user_id, local_date, xp, sessions)
      VALUES (${userId}::uuid, ${day}::date, ${xp.total}, 1)
      ON CONFLICT (user_id, local_date) DO UPDATE
        SET xp = daily_activity.xp + EXCLUDED.xp, sessions = daily_activity.sessions + 1
      RETURNING xp, goal_met`;
    const metNow = activity!.xp >= user.dailyGoalXp && !activity!.goal_met;
    if (metNow) {
      await tx.dailyActivity.update({
        where: { userId_localDate: { userId, localDate: toDbDate(day) } },
        data: { goalMet: true },
      });
    }

    const after = streakAfterActivity(before, day);
    const streakData = {
      current: after.current,
      longest: after.longest,
      lastCountedDate: after.lastCountedDate ? toDbDate(after.lastCountedDate) : null,
    };
    await tx.userStreak.upsert({
      where: { userId },
      update: streakData,
      create: { userId, ...streakData },
    });

    return {
      xp,
      streak: { current: after.current, longest: after.longest, extended: after.extended },
      dailyGoal: { xp: activity!.xp, goal: user.dailyGoalXp, metNow },
    };
  }

  async getStats(userId: string): Promise<MeStats> {
    const db = this.prisma.client;
    const user = await db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        timezone: true,
        totalXp: true,
        dailyGoalXp: true,
        gems: true,
        streakFreezes: true,
        streak: true,
      },
    });
    const today = localDateString(user.timezone);
    const activity = await db.dailyActivity.findUnique({
      where: { userId_localDate: { userId, localDate: toDbDate(today) } },
      select: { xp: true },
    });
    const state = {
      current: user.streak?.current ?? 0,
      longest: user.streak?.longest ?? 0,
      lastCountedDate: fromDbDate(user.streak?.lastCountedDate),
    };
    return {
      totalXp: Number(user.totalXp),
      todayXp: activity?.xp ?? 0,
      dailyGoalXp: user.dailyGoalXp,
      streak: {
        ...visibleStreak(state, today),
        longest: state.longest,
        freezes: user.streakFreezes,
      },
      gems: user.gems,
      today,
    };
  }

  async getActivity(userId: string, query: ActivityQuery): Promise<ActivityResponse> {
    if (daysBetween(query.from, query.to) + 1 > MAX_ACTIVITY_DAYS) {
      throw apiError(
        HttpStatus.BAD_REQUEST,
        'RANGE_TOO_LONG',
        `Ask for at most ${MAX_ACTIVITY_DAYS} days at a time.`,
      );
    }
    const rows = await this.prisma.client.dailyActivity.findMany({
      where: {
        userId,
        localDate: { gte: toDbDate(query.from), lte: toDbDate(query.to) },
        xp: { gt: 0 },
      },
      orderBy: { localDate: 'asc' },
      select: { localDate: true, xp: true, goalMet: true },
    });
    return {
      from: query.from,
      to: query.to,
      days: rows.map((r) => ({ date: fromDbDate(r.localDate)!, xp: r.xp, goalMet: r.goalMet })),
    };
  }
}
