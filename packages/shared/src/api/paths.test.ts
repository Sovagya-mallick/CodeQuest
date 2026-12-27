import { describe, expect, it } from 'vitest';
import { onboardingRequestSchema } from './paths.js';

const valid = { subject: '  Spanish ', goal: 'hobby', level: 'beginner', minutesPerDay: 10 };

describe('onboardingRequestSchema', () => {
  it('trims and fills optional fields with null', () => {
    expect(onboardingRequestSchema.parse({ ...valid, notes: '  ' })).toEqual({
      subject: 'Spanish',
      goal: 'hobby',
      level: 'beginner',
      minutesPerDay: 10,
      notes: null,
    });
  });

  it.each([
    ['short subject', { subject: 'a' }],
    ['unknown goal', { goal: 'fun' }],
    ['unknown level', { level: 'expert' }],
    ['minutes not in the list', { minutesPerDay: 7 }],
    ['malformed date', { targetDate: '2027-1-5' }],
    ['impossible date', { targetDate: '2027-02-30' }],
    ['notes too long', { notes: 'x'.repeat(501) }],
  ])('rejects %s', (_label, override) => {
    expect(onboardingRequestSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });
});

describe('sanitizeFileName', () => {
  it('removes control characters and slashes, and has a default', async () => {
    const { sanitizeFileName } = await import('./imports.js');
    expect(sanitizeFileName('../my\u0000road\nmap.csv')).toBe('.._myroadmap.csv');
    expect(sanitizeFileName('')).toBe('pasted-text.csv');
    expect(sanitizeFileName('x'.repeat(200))).toHaveLength(120);
  });
});
