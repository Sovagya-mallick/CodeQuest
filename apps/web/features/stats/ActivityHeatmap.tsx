'use client';

import { type ActivityDay, addDays } from '@codequest/shared';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui';

const WEEKS = 53;
const CELL = 'size-3 rounded-[3px] sm:size-3.5';
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', ''];

/**
 * One hue, light → dark, by XP relative to the daily goal; a day without XP
 * stays neutral. Monday-first weeks, oldest on the left.
 */
const LEVELS = [
  { cls: 'bg-muted', label: 'No XP' },
  { cls: 'bg-green-subtle', label: 'Below the daily goal' },
  { cls: 'bg-green-ring', label: 'Daily goal met' },
  { cls: 'bg-green-vivid', label: 'Twice the daily goal or more' },
] as const;

function level(xp: number, goal: number): number {
  if (xp <= 0) return 0;
  if (xp < goal) return 1;
  return xp < goal * 2 ? 2 : 3;
}

const weekdayIndex = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7; // Mon = 0
const format = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** The first day of a 53-week calendar that ends on the week containing `today`. */
export const heatmapStart = (today: string) =>
  addDays(today, -weekdayIndex(today) - (WEEKS - 1) * 7);

export function ActivityHeatmap({
  today,
  days,
  goal,
}: {
  today: string;
  days: ActivityDay[];
  goal: number;
}) {
  const [hover, setHover] = useState<{ date: string; xp: number } | null>(null);
  const [asTable, setAsTable] = useState(false);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d.xp])), [days]);
  const start = heatmapStart(today);

  const weeks = useMemo(
    () =>
      Array.from({ length: WEEKS }, (_, w) =>
        Array.from({ length: 7 }, (_, d) => {
          const date = addDays(start, w * 7 + d);
          return date > today ? null : { date, xp: byDate.get(date) ?? 0 };
        }),
      ),
    [start, today, byDate],
  );
  const months = weeks.map((week, i) => {
    const first = week[0]?.date;
    if (!first) return '';
    const prev = i > 0 ? weeks[i - 1]![0]?.date : undefined;
    return !prev || prev.slice(5, 7) !== first.slice(5, 7)
      ? new Date(`${first}T00:00:00Z`).toLocaleDateString(undefined, {
          month: 'short',
          timeZone: 'UTC',
        })
      : '';
  });
  const activeDays = days.filter((d) => d.xp > 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="min-h-5 text-sm text-secondary" aria-live="polite">
          {hover
            ? `${format(hover.date)}: ${hover.xp} XP`
            : `${activeDays.length} active day${activeDays.length === 1 ? '' : 's'} in the last year`}
        </p>
        <Button
          label={asTable ? 'Show calendar' : 'Show as table'}
          variant="ghost"
          size="sm"
          onClick={() => setAsTable((v) => !v)}
        />
      </div>

      {asTable ? (
        activeDays.length ? (
          <div className="max-h-72 overflow-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm text-primary">
              <thead className="sticky top-0 bg-surface text-secondary">
                <tr>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 text-right font-medium">XP</th>
                  <th className="px-3 py-2 font-medium">Daily goal</th>
                </tr>
              </thead>
              <tbody>
                {[...activeDays].reverse().map((d) => (
                  <tr key={d.date} className="border-t border-border">
                    <td className="px-3 py-2">{format(d.date)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{d.xp}</td>
                    <td className="px-3 py-2">{d.goalMet ? '✓ Met' : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-secondary">
            No XP yet this year. Finish a lesson to light up your first day.
          </p>
        )
      ) : (
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex flex-col gap-1">
            <div className="flex gap-[2px] pl-8 text-[10px] text-secondary" aria-hidden>
              {months.map((m, i) => (
                <span key={i} className="w-3 overflow-visible whitespace-nowrap sm:w-3.5">
                  {m}
                </span>
              ))}
            </div>
            <div
              className="flex gap-[2px]"
              role="grid"
              aria-label="Daily XP over the last year"
              onMouseLeave={() => setHover(null)}
            >
              <div
                className="flex w-8 flex-col gap-[2px] pr-1 text-[10px] text-secondary"
                aria-hidden
              >
                {WEEKDAYS.map((d, i) => (
                  <span key={i} className="flex h-3 items-center sm:h-3.5">
                    {d}
                  </span>
                ))}
              </div>
              {weeks.map((week, w) => (
                <div key={w} role="row" className="flex flex-col gap-[2px]">
                  {week.map((cell, d) =>
                    cell ? (
                      <span
                        key={d}
                        role="gridcell"
                        tabIndex={cell.date === today ? 0 : -1}
                        aria-label={`${format(cell.date)}: ${cell.xp} XP`}
                        onMouseEnter={() => setHover(cell)}
                        onFocus={() => setHover(cell)}
                        className={`${CELL} ${LEVELS[level(cell.xp, goal)]!.cls} ${
                          cell.date === today
                            ? 'outline-1 outline-offset-1 outline-border-emphasized'
                            : ''
                        } ${hover?.date === cell.date ? 'ring-2 ring-accent' : ''}`}
                      />
                    ) : (
                      <span key={d} className={CELL} aria-hidden />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-secondary">
        <span>Less</span>
        {LEVELS.map((l) => (
          <span key={l.cls} title={l.label} className={`${CELL} ${l.cls}`} />
        ))}
        <span>More</span>
        <span className="ml-2">· goal = {goal} XP a day</span>
      </div>
    </div>
  );
}
