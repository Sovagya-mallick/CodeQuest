import { describe, expect, it } from 'vitest';
import { fillPipLine, PIP_LINES, PIP_MOMENT_MOOD, pickPipLine } from './messages.js';

describe('Pip lines', () => {
  it('fills variables, with "friend" for a missing name', () => {
    expect(
      fillPipLine('Hi {name}, {streak} days, +{xp} XP', { name: 'Ada', streak: 3, xp: 15 }),
    ).toBe('Hi Ada, 3 days, +15 XP');
    expect(fillPipLine('Great job, {name}!')).toBe('Great job, friend!');
  });

  it('never repeats the previous line', () => {
    for (let i = 0; i < 50; i++) {
      const first = pickPipLine('lessonComplete', { name: 'Ada', xp: 10 });
      const second = pickPipLine('lessonComplete', { name: 'Ada', xp: 10 }, first);
      expect(second).not.toBe(first);
    }
  });

  it('has a mood and at least two lines for every moment, all placeholders known', () => {
    for (const [moment, lines] of Object.entries(PIP_LINES)) {
      expect(PIP_MOMENT_MOOD[moment as keyof typeof PIP_LINES]).toBeDefined();
      expect(lines.length).toBeGreaterThanOrEqual(2);
      for (const line of lines)
        expect(line.replace(/\{(name|streak|xp)\}/g, '')).not.toMatch(/[{}]/);
    }
  });
});
