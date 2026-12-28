'use client';

import type { MeStats } from '@codequest/shared';
import NextLink from 'next/link';

/** Streak, today's progress towards the daily goal and total XP: the top bar of the path screen. */
export function StatsBar({ stats }: { stats: MeStats | null }) {
  if (!stats) return <div className="h-9" aria-hidden />;
  const { streak, todayXp, dailyGoalXp, totalXp } = stats;
  const goalPct = Math.min(100, Math.round((100 * todayXp) / Math.max(dailyGoalXp, 1)));
  const chip =
    'flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm font-semibold text-primary';
  return (
    <NextLink
      href="/profile"
      aria-label={`Streak ${streak.current} days${streak.todayCounted ? '' : ', not yet extended today'}. ${todayXp} of ${dailyGoalXp} XP today. ${totalXp} XP in total. Open your profile.`}
      className="flex flex-wrap items-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span className={`${chip} ${streak.todayCounted ? '' : 'text-secondary'}`} title="Day streak">
        <span aria-hidden className={streak.todayCounted ? '' : 'opacity-50 grayscale'}>
          🔥
        </span>
        {streak.current}
      </span>
      <span className={chip} title="Daily goal">
        <span aria-hidden>{goalPct >= 100 ? '✅' : '🎯'}</span>
        <span className="relative h-2 w-14 overflow-hidden rounded-full bg-muted" aria-hidden>
          <span
            className="absolute inset-y-0 left-0 rounded-full bg-green-vivid"
            style={{ width: `${goalPct}%` }}
          />
        </span>
        <span className="tabular-nums">
          {todayXp}/{dailyGoalXp}
        </span>
      </span>
      <span className={chip} title="Total XP">
        <span aria-hidden>⚡</span>
        <span className="tabular-nums">{totalXp.toLocaleString()}</span>
      </span>
    </NextLink>
  );
}
