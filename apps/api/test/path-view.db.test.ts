// Path tree, archive/restore and the active path, against a real database.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/database/prisma.service.js';
import { createDbTestApp, type DbTestApp, hasTestServices } from './support/db-app.js';

const validCsv = readFileSync(
  new URL('../../../packages/shared/src/csv/fixtures/valid.csv', import.meta.url),
);
const answers = { subject: 'DSA', goal: 'interview', level: 'beginner', minutesPerDay: 10 };

describe.skipIf(!hasTestServices)('path view (database)', () => {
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

  /** A learner with one built path (from valid.csv). */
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
    return { token, pathId, userId: me.body.id as string };
  }

  it('returns the tree with the first lesson unlocked and question counts', async () => {
    const { token, pathId } = await learnerWithPath();
    const { body } = await t.http.get(`/api/v1/paths/${pathId}`).set(auth(token)).expect(200);
    expect(body.path).toMatchObject({ id: pathId, status: 'active', isActive: true });
    expect(body.progress).toEqual({ completedSections: 0, totalSections: 4, percent: 0 });
    expect(body.topics.map((x: { title: string }) => x.title)).toEqual(['Arrays', 'Strings']);
    const sections = body.topics.flatMap((x: { subtopics: { sections: unknown[] }[] }) =>
      x.subtopics.flatMap((s) => s.sections),
    ) as Array<{ id: string; title: string; state: string; questionCount: number }>;
    expect(sections.map((s) => [s.title, s.state, s.questionCount])).toEqual([
      ['What is an array', 'unlocked', 2],
      ['Iterating', 'locked', 1],
      ['Pair sum', 'locked', 1],
      ['Immutability', 'locked', 1],
    ]);
    expect(body.next).toEqual({ type: 'section', id: sections[0]!.id });
  });

  it('reflects progress: completed lessons, crowns and the checkpoint', async () => {
    const { token, pathId, userId } = await learnerWithPath();
    const arrays = await prisma.section.findMany({
      where: { pathId, topic: { position: 1 } },
      orderBy: { pathOrder: 'asc' },
    });
    // Complete every lesson of topic 1 (what step 6 will do through lessons).
    for (const s of arrays) {
      await prisma.sectionProgress.upsert({
        where: { userId_sectionId: { userId, sectionId: s.id } },
        create: { userId, sectionId: s.id, pathId, completedAt: new Date(), crowns: 1 },
        update: { completedAt: new Date(), crowns: 2 },
      });
    }
    const { body } = await t.http.get(`/api/v1/paths/${pathId}`).set(auth(token)).expect(200);
    expect(body.progress).toMatchObject({ completedSections: 3, percent: 75 });
    expect(body.topics[0].checkpoint).toEqual({ unlocked: true, passed: false });
    expect(body.topics[0].subtopics[0].sections[0].crowns).toBe(2);
    expect(body.next).toEqual({ type: 'checkpoint', topicId: body.topics[0].id });
  });

  it("keeps other learners' trees private", async () => {
    const { pathId } = await learnerWithPath();
    const other = await t.signup();
    await t.http.get(`/api/v1/paths/${pathId}`).set(auth(other.token)).expect(404);
    await t.http
      .patch(`/api/v1/paths/${pathId}`)
      .set(auth(other.token))
      .send({ subject: 'Mine' })
      .expect(404);
    await t.http.post('/api/v1/me/active-path').set(auth(other.token)).send({ pathId }).expect(404);
  });

  it('renames, archives (clearing the active path) and restores', async () => {
    const { token, pathId } = await learnerWithPath();
    const renamed = await t.http
      .patch(`/api/v1/paths/${pathId}`)
      .set(auth(token))
      .send({ subject: ' Algorithms ' })
      .expect(200);
    expect(renamed.body.subject).toBe('Algorithms');

    const archived = await t.http
      .patch(`/api/v1/paths/${pathId}`)
      .set(auth(token))
      .send({ status: 'archived' })
      .expect(200);
    expect(archived.body).toMatchObject({ status: 'archived', isActive: false });
    expect((await t.http.get('/api/v1/me').set(auth(token))).body.activePathId).toBeNull();
    expect((await t.http.get('/api/v1/paths').set(auth(token))).body.items).toHaveLength(0);
    expect(
      (await t.http.get('/api/v1/paths?archived=true').set(auth(token))).body.items,
    ).toHaveLength(1);
    const blocked = await t.http
      .post('/api/v1/me/active-path')
      .set(auth(token))
      .send({ pathId })
      .expect(409);
    expect(blocked.body.error.code).toBe('PATH_ARCHIVED');

    await t.http
      .patch(`/api/v1/paths/${pathId}`)
      .set(auth(token))
      .send({ status: 'active' })
      .expect(200);
    const me = await t.http
      .post('/api/v1/me/active-path')
      .set(auth(token))
      .send({ pathId })
      .expect(200);
    expect(me.body.activePathId).toBe(pathId);
  });

  it('refuses to archive or activate a draft', async () => {
    const { token } = await t.signup();
    const { body } = await t.http
      .post('/api/v1/onboarding')
      .set(auth(token))
      .send(answers)
      .expect(201);
    const res = await t.http
      .patch(`/api/v1/paths/${body.pathId}`)
      .set(auth(token))
      .send({ status: 'archived' })
      .expect(409);
    expect(res.body.error.code).toBe('PATH_IS_DRAFT');
    // A draft's tree is empty; the web app sends the learner to setup.
    const tree = await t.http.get(`/api/v1/paths/${body.pathId}`).set(auth(token)).expect(200);
    expect(tree.body).toMatchObject({ topics: [], next: null, path: { status: 'draft' } });
  });
});
