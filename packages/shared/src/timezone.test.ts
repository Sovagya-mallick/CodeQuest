import { describe, expect, it } from 'vitest';
import { daysBetween, isValidTimeZone, localDateString } from './timezone.js';

describe('time zone helpers', () => {
  it('validates IANA names', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });

  it('gives the local date in a zone', () => {
    const at = new Date('2026-12-27T20:00:00Z');
    expect(localDateString('Asia/Kolkata', at)).toBe('2026-12-28');
    expect(localDateString('America/New_York', at)).toBe('2026-12-27');
  });

  it('counts days between dates', () => {
    expect(daysBetween('2026-12-27', '2027-01-10')).toBe(14);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-12-27', '2026-12-26')).toBe(-1);
  });
});
