import { describe, expect, it } from 'vitest';
import { addDays, sessionXp, streakAfterActivity, visibleStreak } from './xp.js';

describe('sessionXp', () => {
  it('pays 10 for a lesson, +5 at 90%, +5 more for perfect', () => {
    expect(sessionXp('lesson', 70).total).toBe(10);
    expect(sessionXp('lesson', 90).total).toBe(15);
    expect(sessionXp('lesson', 100)).toEqual({
      total: 20,
      breakdown: [
        { label: 'Lesson complete', amount: 10 },
        { label: 'Accuracy 90%+', amount: 5 },
        { label: 'Perfect lesson', amount: 5 },
      ],
    });
  });
  it('pays 3 for effort below 70% and 20 for a passed checkpoint', () => {
    expect(sessionXp('lesson', 69).total).toBe(3);
    expect(sessionXp('checkpoint', 50).total).toBe(3);
    expect(sessionXp('checkpoint', 100).total).toBe(20);
  });
});

describe('streaks', () => {
  const none = { current: 0, longest: 0, lastCountedDate: null };
  it('starts, extends, keeps and restarts', () => {
    const d1 = streakAfterActivity(none, '2026-12-27');
    expect(d1).toEqual({ current: 1, longest: 1, lastCountedDate: '2026-12-27', extended: true });
    const sameDay = streakAfterActivity(d1, '2026-12-27');
    expect(sameDay).toMatchObject({ current: 1, extended: false });
    const d2 = streakAfterActivity(d1, '2026-12-28');
    expect(d2).toMatchObject({ current: 2, longest: 2, extended: true });
    const gap = streakAfterActivity(
      { current: 5, longest: 9, lastCountedDate: '2026-12-20' },
      '2026-12-28',
    );
    expect(gap).toEqual({ current: 1, longest: 9, lastCountedDate: '2026-12-28', extended: true });
  });
  it('ignores activity dated before the last counted day', () => {
    const s = { current: 3, longest: 3, lastCountedDate: '2026-12-28' };
    expect(streakAfterActivity(s, '2026-12-27')).toEqual({ ...s, extended: false });
  });
  it('shows a streak only while it is alive', () => {
    const s = { current: 4, longest: 4, lastCountedDate: '2026-12-27' };
    expect(visibleStreak(s, '2026-12-27')).toEqual({ current: 4, todayCounted: true });
    expect(visibleStreak(s, '2026-12-28')).toEqual({ current: 4, todayCounted: false });
    expect(visibleStreak(s, '2026-12-29')).toEqual({ current: 0, todayCounted: false });
    expect(
      visibleStreak({ current: 0, longest: 0, lastCountedDate: null }, '2026-12-29').current,
    ).toBe(0);
  });
  it('adds days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
});
