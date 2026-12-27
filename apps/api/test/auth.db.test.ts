// Auth flows against a real PostgreSQL and Redis (LLD section 16).
// Runs when TEST_DATABASE_URL and TEST_REDIS_URL are set (CI sets them, with
// migrations applied); skipped otherwise. Uses random emails, so it never
// clashes with existing data and needs no cleanup.
import type { INestApplication } from '@nestjs/common';
import type request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/database/prisma.service.js';
import type { EmailMessage } from '../src/email/email.service.js';
import { createDbTestApp, hasTestServices, uniqueEmail } from './support/db-app.js';

describe.skipIf(!hasTestServices)('auth (database)', () => {
  let app: INestApplication;
  let http: Awaited<ReturnType<typeof createDbTestApp>>['http'];
  let sent: EmailMessage[];
  let resetRateLimits: () => Promise<void>;
  const email = uniqueEmail();
  const password = 'correct horse battery';

  /** The cq_refresh cookie from a response, as a Cookie header value. */
  const refreshCookie = (res: request.Response) => {
    const header = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    return header.find((c) => c.startsWith('cq_refresh='))?.split(';')[0] ?? '';
  };
  const lastToken = (kind: 'verify-email' | 'reset-password') => {
    const msg = [...sent].reverse().find((m) => m.text.includes(`/${kind}#token=`));
    return msg?.text.match(/token=([\w-]+)/)?.[1] ?? '';
  };

  beforeAll(async () => {
    ({ app, http, sent, resetRateLimits } = await createDbTestApp());
  });

  afterAll(async () => {
    await app?.close();
  });

  let accessToken = '';
  let cookie = '';

  it('signs up, sets a safe refresh cookie and sends a verification email', async () => {
    const res = await http
      .post('/api/v1/auth/signup')
      .send({ email: email.toUpperCase(), password, name: 'Ada', timezone: 'Asia/Kolkata' })
      .expect(201);
    expect(res.body.user).toMatchObject({ email, emailVerified: false, timezone: 'Asia/Kolkata' });
    accessToken = res.body.accessToken;
    cookie = refreshCookie(res);
    const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';');
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/SameSite=Strict/i);
    expect(raw).toMatch(/Path=\/api\/v1\/auth/);
    expect(lastToken('verify-email')).not.toBe('');
  });

  it('refuses a second account with the same email', async () => {
    const res = await http
      .post('/api/v1/auth/signup')
      .send({ email, password: 'another fine one', name: 'X', timezone: 'UTC' })
      .expect(409);
    expect(res.body.error.code).toBe('EMAIL_IN_USE');
  });

  it('serves and updates /me only with a valid token', async () => {
    await http.get('/api/v1/me').expect(401);
    await http.get('/api/v1/me').set('Authorization', `Bearer ${accessToken}x`).expect(401);
    const res = await http
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ dailyGoalXp: 50, reminderTime: '07:30', timezone: 'Europe/London' })
      .expect(200);
    expect(res.body).toMatchObject({ dailyGoalXp: 50, reminderTime: '07:30', hasPassword: true });
    const again = await http
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ timezone: 'Asia/Tokyo' })
      .expect(409);
    expect(again.body.error.code).toBe('TIMEZONE_CHANGE_TOO_SOON');
  });

  it('verifies the email once', async () => {
    const token = lastToken('verify-email');
    await http.post('/api/v1/auth/verify-email').send({ token }).expect(204);
    await http.post('/api/v1/auth/verify-email').send({ token }).expect(400);
    const me = await http.get('/api/v1/me').set('Authorization', `Bearer ${accessToken}`);
    expect(me.body.emailVerified).toBe(true);
  });

  it('rotates refresh tokens and revokes the family when an old one is replayed', async () => {
    const first = await http.post('/api/v1/auth/refresh').set('Cookie', cookie).expect(200);
    const rotated = refreshCookie(first);
    expect(rotated).not.toBe(cookie);

    // Within the grace period an old token still works (two tabs refreshing at once).
    await http.post('/api/v1/auth/refresh').set('Cookie', cookie).expect(200);

    // Pretend the grace period has passed, then replay the old token.
    await app.get(PrismaService).client.refreshToken.updateMany({
      where: { user: { email }, revokedAt: { not: null } },
      data: { revokedAt: new Date(Date.now() - 60_000) },
    });
    await http.post('/api/v1/auth/refresh').set('Cookie', cookie).expect(401);
    await http.post('/api/v1/auth/refresh').set('Cookie', rotated).expect(401);
  });

  it('gives the same error for an unknown email and a wrong password, then locks', async () => {
    await resetRateLimits();
    const unknown = await http
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever' })
      .expect(401);
    expect(unknown.body.error.code).toBe('INVALID_CREDENTIALS');
    for (let i = 0; i < 5; i++) {
      await http
        .post('/api/v1/auth/login')
        .send({ email, password: `wrong ${i}` })
        .expect(401);
    }
    const locked = await http.post('/api/v1/auth/login').send({ email, password }).expect(429);
    expect(locked.headers['retry-after']).toBeDefined();
  });

  it('logs in and out', async () => {
    await resetRateLimits();
    const res = await http.post('/api/v1/auth/login').send({ email, password }).expect(200);
    const c = refreshCookie(res);
    await http.post('/api/v1/auth/logout').set('Cookie', c).expect(204);
    await http.post('/api/v1/auth/refresh').set('Cookie', c).expect(401);
  });

  it('resets the password with a single-use link and signs out other sessions', async () => {
    await resetRateLimits();
    const login = await http.post('/api/v1/auth/login').send({ email, password }).expect(200);
    const session = refreshCookie(login);

    await http
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@example.com' })
      .expect(204);
    await http.post('/api/v1/auth/forgot-password').send({ email }).expect(204);
    const token = lastToken('reset-password');
    const newPassword = 'a brand new secret';
    await http.post('/api/v1/auth/reset-password').send({ token, newPassword }).expect(204);
    await http.post('/api/v1/auth/reset-password').send({ token, newPassword }).expect(400);

    await http.post('/api/v1/auth/refresh').set('Cookie', session).expect(401);
    await http.post('/api/v1/auth/login').send({ email, password }).expect(401);
    await http.post('/api/v1/auth/login').send({ email, password: newPassword }).expect(200);
  });
});
