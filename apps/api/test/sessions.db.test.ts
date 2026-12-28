// Lesson and checkpoint sessions, end to end against a real database.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/database/prisma.service.js';
import { createDbTestApp, type DbTestApp, hasTestServices } from './support/db-app.js';

const validCsv = readFileSync(
  new URL('../../../packages/shared/src/csv/fixtures/valid.csv', import.meta.url),
);
const answers = { subject: 'DSA', goal: 'interview', level: 'beginner', minutesPerDay: 10 };

type Card = { mode: 'learn' | 'question'; itemId: string; type?: string };
type State = { id: string; step: number; totalSteps: number; current: Card | null; status: string };

describe.skipIf(!hasTestServices)('sessions (database)', () => {
  let t: DbTestApp;
  let prisma: PrismaService['client'];
  beforeAll(async () => {
    t = await createDbTestApp();
    prisma = t.app.get(PrismaService).client;
  });
  afterAll(async () => {
    await t?.app.close();
  });
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function learnerWithPath() {
    const { token } = await t.signup();
    const onboarding = await t.http
      .post('/api/v1/onboarding')
      .set(auth(token))
      .send(answers)
      .expect(201);
    const pathId = onboarding.body.pathId as string;
    const imp = await t.http
      .post(`/api/v1/imports?pathId=${pathId}`)
      .set(auth(token))
      .set('Content-Type', 'text/csv')
      .send(validCsv)
      .expect(201);
    await t.http.post(`/api/v1/imports/${imp.body.id}/confirm`).set(auth(token)).expect(200);
    const me = await t.http.get('/api/v1/me').set(auth(token));
    const sections = await prisma.section.findMany({
      where: { pathId },
      orderBy: { pathOrder: 'asc' },
    });
    const topics = await prisma.topic.findMany({ where: { pathId }, orderBy: { position: 'asc' } });
    return { token, pathId, userId: me.body.id as string, sections, topics };
  }

  /** The body that answers this card right (or wrong). */
  async function answerFor(card: Card, right: boolean) {
    if (card.mode === 'learn') return {};
    const item = await prisma.item.findUniqueOrThrow({ where: { id: card.itemId } });
    switch (item.type) {
      case 'mcq':
        return { answer: right ? item.answer : item.answer === 'A' ? 'B' : 'A' };
      case 'true_false':
        return { answer: right ? item.answer : item.answer === 'TRUE' ? 'FALSE' : 'TRUE' };
      case 'fill_blank':
        return { answer: right ? item.answer.split('|')[0] : 'something else entirely' };
      default:
        return { selfRating: right ? 'knew' : 'didnt_know' };
    }
  }

  /** Answers every card; `wrongFirst` lists item ids to get wrong on the first try. */
  async function play(token: string, state: State, wrongFirst: string[] = []) {
    const seen = new Set<string>();
    let card = state.current;
    let step = state.step;
    while (card) {
      const right = !(wrongFirst.includes(card.itemId) && !seen.has(card.itemId));
      seen.add(card.itemId);
      const res = await t.http
        .post(`/api/v1/sessions/${state.id}/answers`)
        .set(auth(token))
        .send({ step, ...(await answerFor(card, right)), timeMs: 1200 })
        .expect(200);
      card = res.body.next;
      step = res.body.step;
    }
    return t.http.post(`/api/v1/sessions/${state.id}/complete`).set(auth(token)).expect(200);
  }

  const startLesson = async (token: string, sectionId: string) =>
    (await t.http.post(`/api/v1/sections/${sectionId}/sessions`).set(auth(token)).expect(201))
      .body as State;

  it('plays a first lesson: notes first, grading, crown, next lesson unlocked', async () => {
    const { token, pathId, sections } = await learnerWithPath();
    const state = await startLesson(token, sections[0]!.id);
    expect(state).toMatchObject({
      status: 'active',
      step: 0,
      totalSteps: 3,
      title: 'What is an array',
    });
    expect(state.current).toMatchObject({ mode: 'learn', title: 'Arrays in one line' });
    expect(JSON.stringify(state)).not.toContain('"answer"');

    const done = await play(token, state);
    expect(done.body).toMatchObject({
      kind: 'lesson',
      score: 100,
      passed: true,
      correct: 2,
      graded: 2,
      crowns: 1,
      crownGained: true,
      firstCompletion: true,
      unlocked: [{ type: 'section', id: sections[1]!.id }],
      pathCompleted: false,
    });
    // A repeated /complete returns the stored result.
    const again = await t.http
      .post(`/api/v1/sessions/${state.id}/complete`)
      .set(auth(token))
      .expect(200);
    expect(again.body).toEqual(done.body);

    const tree = await t.http.get(`/api/v1/paths/${pathId}`).set(auth(token)).expect(200);
    const states = tree.body.topics[0].subtopics[0].sections.map((s: { state: string }) => s.state);
    expect(states).toEqual(['completed', 'unlocked']);
  });

  it('adds one retry for a wrong answer; retries do not change the score', async () => {
    const { token, sections, userId } = await learnerWithPath();
    const state = await startLesson(token, sections[0]!.id);
    const mcq = await prisma.item.findFirstOrThrow({
      where: { sectionId: sections[0]!.id, type: 'mcq' },
    });

    // Answer up to the mcq, then get it wrong.
    let card = state.current!;
    let step = 0;
    while (card.itemId !== mcq.id) {
      const res = await t.http
        .post(`/api/v1/sessions/${state.id}/answers`)
        .set(auth(token))
        .send({ step, ...(await answerFor(card, true)) })
        .expect(200);
      card = res.body.next;
      step = res.body.step;
    }
    const wrong = await t.http
      .post(`/api/v1/sessions/${state.id}/answers`)
      .set(auth(token))
      .send({ step, answer: 'C' })
      .expect(200);
    expect(wrong.body).toMatchObject({
      result: 'wrong',
      correctAnswer: 'O(1)',
      explanation: 'Address is computed directly from the index.',
      retryAdded: true,
      totalSteps: 4,
    });
    const done = await play(token, { ...state, step: wrong.body.step, current: wrong.body.next });
    expect(done.body).toMatchObject({ score: 50, passed: false, crowns: 0, unlocked: [] });
    const progress = await prisma.sectionProgress.findUniqueOrThrow({
      where: { userId_sectionId: { userId, sectionId: sections[0]!.id } },
    });
    expect(progress).toMatchObject({ attempts: 1, bestScore: 50, crowns: 0, completedAt: null });
  });

  it('is idempotent per step and rejects out-of-order, invalid and unfinished work', async () => {
    const { token, sections } = await learnerWithPath();
    const state = await startLesson(token, sections[0]!.id);
    const url = `/api/v1/sessions/${state.id}`;

    await t.http.post(`${url}/complete`).set(auth(token)).expect(409);
    const ahead = await t.http
      .post(`${url}/answers`)
      .set(auth(token))
      .send({ step: 2 })
      .expect(409);
    expect(ahead.body.error.code).toBe('STEP_OUT_OF_ORDER');

    const first = await t.http
      .post(`${url}/answers`)
      .set(auth(token))
      .send({ step: 0 })
      .expect(200);
    const repeat = await t.http
      .post(`${url}/answers`)
      .set(auth(token))
      .send({ step: 0 })
      .expect(200);
    expect(repeat.body).toEqual(first.body);
    expect(await prisma.sessionAnswer.count({ where: { sessionId: state.id } })).toBe(1);

    const next = first.body.next as Card;
    const bad = next.type === 'mcq' ? { answer: 'E' } : { answer: 'MAYBE' };
    const invalid = await t.http
      .post(`${url}/answers`)
      .set(auth(token))
      .send({ step: 1, ...bad })
      .expect(400);
    expect(invalid.body.error.code).toBe('ANSWER_INVALID');
  });

  it('handles a double tap: parallel answers to the same step store one answer', async () => {
    const { token, sections } = await learnerWithPath();
    const state = await startLesson(token, sections[0]!.id);
    const url = `/api/v1/sessions/${state.id}/answers`;
    const [a, b] = await Promise.all([
      t.http.post(url).set(auth(token)).send({ step: 0 }),
      t.http.post(url).set(auth(token)).send({ step: 0 }),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body).toEqual(b.body);
    expect(await prisma.sessionAnswer.count({ where: { sessionId: state.id } })).toBe(1);
    expect((await prisma.studySession.findUniqueOrThrow({ where: { id: state.id } })).cursor).toBe(
      1,
    );
  });

  it('refuses locked lessons and checkpoints, and other learners', async () => {
    const { token, sections, topics } = await learnerWithPath();
    const locked = await t.http
      .post(`/api/v1/sections/${sections[1]!.id}/sessions`)
      .set(auth(token))
      .expect(409);
    expect(locked.body.error.code).toBe('SECTION_LOCKED');
    const cp = await t.http
      .post(`/api/v1/topics/${topics[0]!.id}/checkpoint-sessions`)
      .set(auth(token))
      .expect(409);
    expect(cp.body.error.code).toBe('CHECKPOINT_LOCKED');

    const state = await startLesson(token, sections[0]!.id);
    const other = await t.signup();
    await t.http.get(`/api/v1/sessions/${state.id}`).set(auth(other.token)).expect(404);
    await t.http
      .post(`/api/v1/sections/${sections[0]!.id}/sessions`)
      .set(auth(other.token))
      .expect(404);
  });

  it('abandons the older session when a new one starts, and expires old sessions', async () => {
    const { token, sections } = await learnerWithPath();
    const a = await startLesson(token, sections[0]!.id);
    const b = await startLesson(token, sections[0]!.id);
    const old = await t.http.get(`/api/v1/sessions/${a.id}`).set(auth(token)).expect(200);
    expect(old.body).toMatchObject({ status: 'abandoned', current: null });
    const late = await t.http
      .post(`/api/v1/sessions/${a.id}/answers`)
      .set(auth(token))
      .send({ step: 0 })
      .expect(409);
    expect(late.body.error.code).toBe('SESSION_NOT_ACTIVE');

    await prisma.studySession.update({
      where: { id: b.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await t.http
      .post(`/api/v1/sessions/${b.id}/answers`)
      .set(auth(token))
      .send({ step: 0 })
      .expect(410);
    expect(expired.body.error.code).toBe('SESSION_EXPIRED');
    expect((await prisma.studySession.findUniqueOrThrow({ where: { id: b.id } })).status).toBe(
      'abandoned',
    );

    const c = await startLesson(token, sections[0]!.id);
    await t.http.post(`/api/v1/sessions/${c.id}/abandon`).set(auth(token)).expect(204);
    expect((await prisma.studySession.findUniqueOrThrow({ where: { id: c.id } })).status).toBe(
      'abandoned',
    );
  });

  it('gives replay crowns only for ≥ 90% on a new local day', async () => {
    const { token, sections, userId } = await learnerWithPath();
    await play(token, await startLesson(token, sections[0]!.id));

    const replay = await startLesson(token, sections[0]!.id);
    // Replays put the notes last.
    expect(replay.current?.mode).toBe('question');
    const sameDay = await play(token, replay);
    expect(sameDay.body).toMatchObject({
      passed: true,
      crowns: 1,
      crownGained: false,
      firstCompletion: false,
      unlocked: [],
    });

    const key = { userId_sectionId: { userId, sectionId: sections[0]!.id } };
    await prisma.sectionProgress.update({
      where: key,
      data: { lastCrownOn: new Date('2026-01-01T00:00:00Z') },
    });
    const nextDay = await play(token, await startLesson(token, sections[0]!.id));
    expect(nextDay.body).toMatchObject({ crowns: 2, crownGained: true });
    expect((await prisma.sectionProgress.findUniqueOrThrow({ where: key })).attempts).toBe(3);
  });

  it('walks a whole path: last lesson opens the checkpoint, checkpoints open the next topic', async () => {
    const { token, pathId, sections, topics } = await learnerWithPath();
    const results = [];
    for (const s of sections.slice(0, 3))
      results.push((await play(token, await startLesson(token, s.id))).body);
    expect(results[2].unlocked).toEqual([{ type: 'checkpoint', topicId: topics[0]!.id }]);

    const cp1 = await t.http
      .post(`/api/v1/topics/${topics[0]!.id}/checkpoint-sessions`)
      .set(auth(token))
      .expect(201);
    expect(cp1.body).toMatchObject({
      kind: 'checkpoint',
      title: 'Checkpoint: Arrays',
      totalSteps: 4,
    });
    const cp1Done = await play(token, cp1.body);
    expect(cp1Done.body).toMatchObject({
      kind: 'checkpoint',
      passed: true,
      crowns: null,
      unlocked: [{ type: 'section', id: sections[3]!.id }],
      pathCompleted: false,
    });

    const last = await play(token, await startLesson(token, sections[3]!.id));
    expect(last.body.unlocked).toEqual([{ type: 'checkpoint', topicId: topics[1]!.id }]);
    const cp2 = await t.http
      .post(`/api/v1/topics/${topics[1]!.id}/checkpoint-sessions`)
      .set(auth(token))
      .expect(201);
    const cp2Done = await play(token, cp2.body);
    expect(cp2Done.body).toMatchObject({ passed: true, unlocked: [], pathCompleted: true });

    const tree = await t.http.get(`/api/v1/paths/${pathId}`).set(auth(token)).expect(200);
    expect(tree.body.progress).toMatchObject({ completedSections: 4, percent: 100 });
    expect(tree.body.next).toBeNull();
  });

  it('a failed checkpoint unlocks nothing', async () => {
    const { token, sections, topics } = await learnerWithPath();
    for (const s of sections.slice(0, 3)) await play(token, await startLesson(token, s.id));
    const cp = await t.http
      .post(`/api/v1/topics/${topics[0]!.id}/checkpoint-sessions`)
      .set(auth(token))
      .expect(201);
    const items = await prisma.item.findMany({
      where: { section: { topicId: topics[0]!.id }, type: { not: 'note' } },
    });
    const done = await play(
      token,
      cp.body,
      items.slice(0, 2).map((i) => i.id),
    );
    expect(done.body).toMatchObject({ score: 50, passed: false, unlocked: [] });
  });

  // ─── XP, streaks and the daily goal (step 7) ───────────────────────────────

  const stats = async (token: string) =>
    (await t.http.get('/api/v1/me/stats').set(auth(token)).expect(200)).body;

  it('pays XP once, counts today for the streak and marks the daily goal', async () => {
    const { token, sections, userId } = await learnerWithPath();
    const state = await startLesson(token, sections[0]!.id);
    const first = await play(token, state);
    expect(first.body.xp).toEqual({
      total: 20,
      breakdown: [
        { label: 'Lesson complete', amount: 10 },
        { label: 'Accuracy 90%+', amount: 5 },
        { label: 'Perfect lesson', amount: 5 },
      ],
    });
    expect(first.body.streak).toEqual({ current: 1, longest: 1, extended: true });
    expect(first.body.dailyGoal).toEqual({ xp: 20, goal: 20, metNow: true });

    // A repeated /complete pays nothing more.
    await t.http.post(`/api/v1/sessions/${state.id}/complete`).set(auth(token)).expect(200);
    const s1 = await stats(token);
    expect(s1).toMatchObject({
      totalXp: 20,
      todayXp: 20,
      dailyGoalXp: 20,
      streak: { current: 1, longest: 1, todayCounted: true, freezes: 0 },
    });

    // A failed lesson the same day: effort XP, no new streak day, goal already met.
    const mcq = await prisma.item.findFirstOrThrow({
      where: { sectionId: sections[1]!.id, type: { not: 'note' } },
    });
    const failed = await play(token, await startLesson(token, sections[1]!.id), [mcq.id]);
    expect(failed.body).toMatchObject({
      passed: false,
      xp: { total: 3 },
      streak: { current: 1, extended: false },
      dailyGoal: { xp: 23, metNow: false },
    });
    const s2 = await stats(token);
    expect(s2).toMatchObject({ totalXp: 23, todayXp: 23 });
    const day = await prisma.dailyActivity.findFirstOrThrow({ where: { userId } });
    expect(day).toMatchObject({ xp: 23, sessions: 2, goalMet: true });
    expect(await prisma.xpEvent.count({ where: { userId } })).toBe(2);

    const activity = await t.http
      .get(`/api/v1/me/activity?from=${s2.today}&to=${s2.today}`)
      .set(auth(token))
      .expect(200);
    expect(activity.body.days).toEqual([{ date: s2.today, xp: 23, goalMet: true }]);
  });

  it('extends a streak from yesterday, restarts after a gap, and hides a dead one', async () => {
    const { token, sections, userId } = await learnerWithPath();
    const { today } = await stats(token);
    const shift = (n: number) => {
      const d = new Date(`${today}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + n);
      return d;
    };
    await prisma.userStreak.create({
      data: { userId, current: 4, longest: 6, lastCountedDate: shift(-1) },
    });
    expect((await stats(token)).streak).toMatchObject({
      current: 4,
      longest: 6,
      todayCounted: false,
    });
    const done = await play(token, await startLesson(token, sections[0]!.id));
    expect(done.body.streak).toEqual({ current: 5, longest: 6, extended: true });

    await prisma.userStreak.update({
      where: { userId },
      data: { current: 9, longest: 9, lastCountedDate: shift(-3) },
    });
    expect((await stats(token)).streak).toMatchObject({ current: 0, longest: 9 });
    const again = await play(token, await startLesson(token, sections[0]!.id));
    expect(again.body.streak).toEqual({ current: 1, longest: 9, extended: true });
  });

  it('validates the activity range', async () => {
    const { token } = await t.signup();
    const bad = await t.http
      .get('/api/v1/me/activity?from=2026-12-10&to=2026-12-01')
      .set(auth(token))
      .expect(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    const long = await t.http
      .get('/api/v1/me/activity?from=2024-01-01&to=2026-12-01')
      .set(auth(token))
      .expect(400);
    expect(long.body.error.code).toBe('RANGE_TOO_LONG');
    await t.http
      .get('/api/v1/me/activity?from=2026-01-01&to=2026-12-31')
      .set(auth(token))
      .expect(200);
    await t.http.get('/api/v1/me/stats').expect(401);
  });
});
