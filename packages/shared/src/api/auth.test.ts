import { describe, expect, it } from 'vitest';
import { loginRequestSchema, signupRequestSchema, updateMeRequestSchema } from './auth.js';

const validSignup = {
  email: '  Ada@Example.COM ',
  password: 'correct horse battery',
  name: ' Ada ',
  timezone: 'Asia/Kolkata',
};

describe('signupRequestSchema', () => {
  it('normalizes email and name', () => {
    const parsed = signupRequestSchema.parse(validSignup);
    expect(parsed.email).toBe('ada@example.com');
    expect(parsed.name).toBe('Ada');
  });

  it.each([
    ['short password', { password: 'short' }],
    ['common password', { password: 'Password123' }],
    ['bad email', { email: 'not-an-email' }],
    ['empty name', { name: '   ' }],
    ['unknown time zone', { timezone: 'Mars/Olympus' }],
  ])('rejects a %s', (_label, override) => {
    expect(signupRequestSchema.safeParse({ ...validSignup, ...override }).success).toBe(false);
  });
});

describe('loginRequestSchema', () => {
  it('accepts any non-empty password (old passwords stay valid)', () => {
    expect(loginRequestSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });
});

describe('updateMeRequestSchema', () => {
  it('accepts a partial update', () => {
    expect(updateMeRequestSchema.parse({ dailyGoalXp: 50, reminderTime: null })).toEqual({
      dailyGoalXp: 50,
      reminderTime: null,
    });
  });

  it.each([
    ['goal not in the list', { dailyGoalXp: 30 }],
    ['bad reminder time', { reminderTime: '25:00' }],
    ['unknown field', { role: 'admin' }],
  ])('rejects a %s', (_label, body) => {
    expect(updateMeRequestSchema.safeParse(body).success).toBe(false);
  });
});
