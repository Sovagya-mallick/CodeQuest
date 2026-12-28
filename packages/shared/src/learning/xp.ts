// XP and streaks (LLD sections 6.6 and 6.7). Pure; the API applies them inside
// the session-completion transaction.
import { LEARNING_RULES } from '../constants.js';
import { daysBetween } from '../timezone.js';

export const XP_RULES = {
  lessonCompleted: 10,
  accuracyBonus: 5,
  accuracyBonusScore: 90,
  perfectBonus: 5,
  /** Effort reward for a lesson or checkpoint below 70%. */
  effort: 3,
  checkpointPassed: 20,
} as const;

export interface XpLine {
  label: string;
  amount: number;
}

export function sessionXp(
  kind: 'lesson' | 'checkpoint',
  score: number,
): { total: number; breakdown: XpLine[] } {
  const passed = score >= LEARNING_RULES.passScorePercent;
  const breakdown: XpLine[] = [];
  if (!passed) {
    breakdown.push({ label: 'Effort', amount: XP_RULES.effort });
  } else if (kind === 'checkpoint') {
    breakdown.push({ label: 'Checkpoint passed', amount: XP_RULES.checkpointPassed });
  } else {
    breakdown.push({ label: 'Lesson complete', amount: XP_RULES.lessonCompleted });
    if (score >= XP_RULES.accuracyBonusScore) {
      breakdown.push({ label: 'Accuracy 90%+', amount: XP_RULES.accuracyBonus });
    }
    // No hearts in the MVP, so "perfect" is simply 100% on the first try.
    if (score === 100) breakdown.push({ label: 'Perfect lesson', amount: XP_RULES.perfectBonus });
  }
  return { total: breakdown.reduce((sum, l) => sum + l.amount, 0), breakdown };
}

export interface StreakState {
  current: number;
  longest: number;
  /** "YYYY-MM-DD": the last local date that counted. */
  lastCountedDate: string | null;
}

/** Activity on local date `day` (LLD 6.7 onActivity). */
export function streakAfterActivity(
  s: StreakState,
  day: string,
): StreakState & { extended: boolean } {
  if (s.lastCountedDate === day) return { ...s, extended: false };
  // An activity dated before the last counted day (a lesson started before midnight
  // and finished after another one) changes nothing.
  if (s.lastCountedDate && daysBetween(s.lastCountedDate, day) < 0)
    return { ...s, extended: false };
  const current =
    s.lastCountedDate && daysBetween(s.lastCountedDate, day) === 1 ? s.current + 1 : 1;
  return { current, longest: Math.max(s.longest, current), lastCountedDate: day, extended: true };
}

/** The streak to show today: it is only alive if the last counted day is today or yesterday. */
export function visibleStreak(
  s: StreakState,
  today: string,
): { current: number; todayCounted: boolean } {
  if (!s.lastCountedDate) return { current: 0, todayCounted: false };
  const gap = daysBetween(s.lastCountedDate, today);
  return { current: gap <= 1 ? s.current : 0, todayCounted: gap <= 0 };
}

/** "YYYY-MM-DD" plus n days (n may be negative). */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
