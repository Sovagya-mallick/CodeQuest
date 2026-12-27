import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { readCookie } from './cookies.js';

const req = (cookie?: string) => ({ headers: { cookie } }) as unknown as Request;

describe('readCookie', () => {
  it('finds a cookie among others', () => {
    expect(readCookie(req('a=1; cq_refresh=abc%2Fdef; b=2'), 'cq_refresh')).toBe('abc/def');
  });
  it('returns undefined when missing or malformed', () => {
    expect(readCookie(req(), 'x')).toBeUndefined();
    expect(readCookie(req('x=%E0%A4%A'), 'x')).toBeUndefined();
    expect(readCookie(req('xy=1'), 'x')).toBeUndefined();
  });
});
