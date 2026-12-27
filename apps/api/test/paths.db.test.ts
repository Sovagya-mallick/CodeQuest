// Onboarding and paths against a real database. See test/support/db-app.ts.
import { LEARNING_RULES, localDateString } from '@codequest/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbTestApp, type DbTestApp, hasTestServices } from './support/db-app.js';

const answers = {
  subject: 'Organic Chemistry',
  goal: 'exam',
  level: 'beginner',
  minutesPerDay: 15,
  notes: 'Focus on reaction mechanisms',
};

const daysFromToday = (n: number, tz = 'UTC') =>
  localDateString(tz, new Date(Date.now() + n * 86_400_000));

describe.skipIf(!hasTestServices)('onboarding and paths (database)', () => {
  let t: DbTestApp;
  beforeAll(async () => {
    t = await createDbTestApp();
  });
  afterAll(async () => {
    await t?.app.close();
  });

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  it('saves a draft path, makes it active and sets the suggested daily goal', async () => {
    const { token } = await t.signup();
    const targetDate = daysFromToday(20);
    const res = await t.http
      .post('/api/v1/onboarding')
      .set(auth(token))
      .send({ ...answers, targetDate })
      .expect(201);
    const pathId = res.body.pathId as string;

    const me = await t.http.get('/api/v1/me').set(auth(token)).expect(200);
    expect(me.body).toMatchObject({ activePathId: pathId, dailyGoalXp: 50 });

    const list = await t.http.get('/api/v1/paths').set(auth(token)).expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).toMatchObject({
      id: pathId,
      subject: 'Organic Chemistry',
      status: 'draft',
      targetDate,
      isActive: true,
    });

    const prompt = await t.http.get(`/api/v1/paths/${pathId}/prompt`).set(auth(token)).expect(200);
    expect(prompt.body.promptVersion).toBe('v1');
    expect(prompt.body.prompt).toContain('SUBJECT: Organic Chemistry');
    expect(prompt.body.prompt).toContain(`15 minutes per day, until ${targetDate}`);
    expect(prompt.body.prompt).toContain('EXTRA FOCUS: Focus on reaction mechanisms');
    // 20 days away: beginner [6, 8] topics scaled by 0.6.
    expect(prompt.body.prompt).toContain('- 4 to 5 topics');
    expect(prompt.body.path.id).toBe(pathId);
  });

  it("hides other learners' paths (404, not 403)", async () => {
    const owner = await t.signup();
    const other = await t.signup();
    const { body } = await t.http
      .post('/api/v1/onboarding')
      .set(auth(owner.token))
      .send(answers)
      .expect(201);
    await t.http.get(`/api/v1/paths/${body.pathId}/prompt`).set(auth(other.token)).expect(404);
    await t.http.delete(`/api/v1/paths/${body.pathId}`).set(auth(other.token)).expect(404);
    await t.http.get('/api/v1/paths/not-a-uuid/prompt').set(auth(owner.token)).expect(404);
    await t.http.get(`/api/v1/paths/${body.pathId}/prompt`).expect(401);
  });

  it('validates the answers and the target date in the learner time zone', async () => {
    const { token } = await t.signup({ timezone: 'Pacific/Kiritimati' });
    const bad = await t.http
      .post('/api/v1/onboarding')
      .set(auth(token))
      .send({ ...answers, goal: 'fun', minutesPerDay: 7 })
      .expect(400);
    expect(bad.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'goal',
      'minutesPerDay',
    ]);
    // "Today" in UTC+14 can already be tomorrow in UTC, so use the learner's local date.
    const today = daysFromToday(0, 'Pacific/Kiritimati');
    const res = await t.http
      .post('/api/v1/onboarding')
      .set(auth(token))
      .send({ ...answers, targetDate: today })
      .expect(400);
    expect(res.body.error.code).toBe('TARGET_DATE_INVALID');
    await t.http
      .post('/api/v1/onboarding')
      .set(auth(token))
      .send({ ...answers, targetDate: daysFromToday(4 * 365) })
      .expect(400);
  });

  it(`allows at most ${LEARNING_RULES.maxActivePathsPerUser} open paths, and delete frees a slot`, async () => {
    const { token } = await t.signup();
    const ids: string[] = [];
    for (let i = 0; i < LEARNING_RULES.maxActivePathsPerUser; i++) {
      const res = await t.http
        .post('/api/v1/onboarding')
        .set(auth(token))
        .send({ ...answers, subject: `Subject ${i}` })
        .expect(201);
      ids.push(res.body.pathId);
    }
    const over = await t.http.post('/api/v1/onboarding').set(auth(token)).send(answers).expect(409);
    expect(over.body.error.code).toBe('PATH_LIMIT_REACHED');

    // Deleting the active path clears it on the user.
    await t.http
      .delete(`/api/v1/paths/${ids.at(-1)}`)
      .set(auth(token))
      .expect(204);
    const me = await t.http.get('/api/v1/me').set(auth(token));
    expect(me.body.activePathId).toBeNull();
    await t.http.post('/api/v1/onboarding').set(auth(token)).send(answers).expect(201);
  });
});
