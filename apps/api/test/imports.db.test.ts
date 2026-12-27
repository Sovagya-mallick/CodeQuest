// CSV import against a real database. See test/support/db-app.ts.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/database/prisma.service.js';
import { createDbTestApp, type DbTestApp, hasTestServices } from './support/db-app.js';

const fixture = (name: string) =>
  readFileSync(new URL(`../../../packages/shared/src/csv/fixtures/${name}`, import.meta.url));

const answers = { subject: 'DSA', goal: 'interview', level: 'beginner', minutesPerDay: 10 };

describe.skipIf(!hasTestServices)('CSV import (database)', () => {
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
  async function learnerWithDraft() {
    const { token } = await t.signup();
    const { body } = await t.http
      .post('/api/v1/onboarding')
      .set(auth(token))
      .send(answers)
      .expect(201);
    return { token, pathId: body.pathId as string };
  }
  const upload = (token: string, pathId: string, body: Buffer | string, fileName = 'roadmap.csv') =>
    t.http
      .post(`/api/v1/imports?pathId=${pathId}&fileName=${encodeURIComponent(fileName)}`)
      .set(auth(token))
      .set('Content-Type', 'text/csv')
      .send(body);

  it('previews a valid file, then confirm builds the path in order', async () => {
    const { token, pathId } = await learnerWithDraft();
    const res = await upload(token, pathId, fixture('valid.csv')).expect(201);
    expect(res.body).toMatchObject({
      status: 'ready_for_review',
      fileName: 'roadmap.csv',
      rowCount: 9,
      errorCount: 0,
      promptVersion: 'v1',
    });
    expect(res.body.preview.counts).toMatchObject({ topics: 2, sections: 4, questions: 5 });
    expect(res.body.expiresAt).toBeTruthy();
    const importId = res.body.id as string;

    const got = await t.http.get(`/api/v1/imports/${importId}`).set(auth(token)).expect(200);
    expect(got.body.id).toBe(importId);

    const confirmed = await t.http
      .post(`/api/v1/imports/${importId}/confirm`)
      .set(auth(token))
      .expect(200);
    expect(confirmed.body).toEqual({ pathId });
    // Idempotent.
    await t.http
      .post(`/api/v1/imports/${importId}/confirm`)
      .set(auth(token))
      .expect(200, { pathId });

    const path = await prisma.learningPath.findUniqueOrThrow({ where: { id: pathId } });
    expect(path).toMatchObject({
      status: 'active',
      version: 1,
      topicCount: 2,
      sectionCount: 4,
      questionCount: 5,
    });
    const sections = await prisma.section.findMany({
      where: { pathId },
      orderBy: { pathOrder: 'asc' },
    });
    expect(sections.map((s) => `${s.pathOrder}:${s.title}`)).toEqual([
      '1:What is an array',
      '2:Iterating',
      '3:Pair sum',
      '4:Immutability',
    ]);
    const items = await prisma.item.findMany({
      where: { sectionId: sections[3]!.id },
      orderBy: { position: 'asc' },
    });
    expect(items.map((i) => [i.type, i.answer])).toEqual([
      ['note', 'In many languages strings cannot be changed in place.'],
      ['mcq', 'B'],
    ]);
    expect(items[1]!.options).toEqual(['list', 'str', 'dict']);
    expect(items[1]!.matchKey).toMatch(/^[0-9a-f]{64}$/);
    // The first lesson is unlocked; the parsed copy is no longer kept.
    const progress = await prisma.sectionProgress.findMany({ where: { pathId } });
    expect(progress.map((p) => p.sectionId)).toEqual([sections[0]!.id]);
    const stored = await prisma.import.findUniqueOrThrow({ where: { id: importId } });
    expect(stored.parsed).toBeNull();

    // A path with a roadmap can't take another upload yet.
    const again = await upload(token, pathId, fixture('valid.csv')).expect(409);
    expect(again.body.error.code).toBe('PATH_HAS_CONTENT');
  });

  it('reports errors with a fix-it prompt and cannot be confirmed', async () => {
    const { token, pathId } = await learnerWithDraft();
    const res = await upload(token, pathId, fixture('errors.csv')).expect(201);
    expect(res.body.status).toBe('failed');
    expect(res.body.errorCount).toBe(8);
    expect(res.body.preview).toBeNull();
    expect(res.body.issues[1]).toMatchObject({
      row: 3,
      code: 'MCQ_ANSWER_INVALID',
      column: 'answer',
    });

    const fix = await t.http
      .get(`/api/v1/imports/${res.body.id}/fix-prompt`)
      .set(auth(token))
      .expect(200);
    expect(fix.body.prompt).toContain('- Row 3: "answer" is "E"');

    const confirm = await t.http
      .post(`/api/v1/imports/${res.body.id}/confirm`)
      .set(auth(token))
      .expect(409);
    expect(confirm.body.error.code).toBe('IMPORT_NOT_READY');
    const path = await prisma.learningPath.findUniqueOrThrow({ where: { id: pathId } });
    expect(path.status).toBe('draft');
  });

  it('builds the path only once when confirm is clicked twice at the same time', async () => {
    const { token, pathId } = await learnerWithDraft();
    const a = await upload(token, pathId, fixture('valid.csv')).expect(201);
    const b = await upload(token, pathId, fixture('continue-parts.txt')).expect(201);
    const results = await Promise.all([
      t.http.post(`/api/v1/imports/${a.body.id}/confirm`).set(auth(token)),
      t.http.post(`/api/v1/imports/${a.body.id}/confirm`).set(auth(token)),
      t.http.post(`/api/v1/imports/${b.body.id}/confirm`).set(auth(token)),
    ]);
    // Every request gets a clean answer: built (200) or refused (409), never a 500.
    expect(results.map((r) => r.status).every((s) => s === 200 || s === 409)).toBe(true);
    const ok = results.filter((r) => r.status === 200);
    expect(ok.length).toBeGreaterThanOrEqual(1);
    expect(await prisma.topic.count({ where: { pathId } })).toBeLessThanOrEqual(2);
    const sections = await prisma.section.count({ where: { pathId } });
    expect([2, 4]).toContain(sections); // one of the two files, never both
    const confirmed = await prisma.import.count({ where: { pathId, status: 'confirmed' } });
    expect(confirmed).toBe(1);
  });

  it('accepts pasted text and rejects non-text, empty and oversized bodies', async () => {
    const { token, pathId } = await learnerWithDraft();
    const pasted = await upload(
      token,
      pathId,
      fixture('continue-parts.txt').toString('utf8'),
      '',
    ).expect(201);
    expect(pasted.body).toMatchObject({ status: 'ready_for_review', fileName: 'pasted-text.csv' });

    const latin1 = Buffer.from('topic_no,topic\n1,Caf\xe9\n', 'latin1');
    const notText = await upload(token, pathId, latin1).expect(400);
    expect(notText.body.error.code).toBe('UPLOAD_NOT_TEXT');
    await upload(token, pathId, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00])).expect(400);
    const empty = await upload(token, pathId, '').expect(400);
    expect(empty.body.error.code).toBe('UPLOAD_EMPTY');
    await upload(token, pathId, Buffer.alloc(5 * 1024 * 1024 + 1, 'a')).expect(413);
    // JSON bodies are refused: the file must be the request body.
    await t.http
      .post(`/api/v1/imports?pathId=${pathId}`)
      .set(auth(token))
      .send({ text: 'x' })
      .expect(415);
  });

  it('keeps imports private and lets the owner discard', async () => {
    const owner = await learnerWithDraft();
    const other = await t.signup();
    const res = await upload(owner.token, owner.pathId, fixture('valid.csv')).expect(201);
    await t.http.get(`/api/v1/imports/${res.body.id}`).set(auth(other.token)).expect(404);
    await t.http.post(`/api/v1/imports/${res.body.id}/confirm`).set(auth(other.token)).expect(404);
    await upload(other.token, owner.pathId, fixture('valid.csv')).expect(404);

    const discarded = await t.http
      .post(`/api/v1/imports/${res.body.id}/discard`)
      .set(auth(owner.token))
      .expect(200);
    expect(discarded.body.status).toBe('discarded');
    await t.http.post(`/api/v1/imports/${res.body.id}/confirm`).set(auth(owner.token)).expect(409);
  });

  it('expires a preview after 24 hours', async () => {
    const { token, pathId } = await learnerWithDraft();
    const res = await upload(token, pathId, fixture('valid.csv')).expect(201);
    await prisma.import.update({
      where: { id: res.body.id },
      data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    });
    const late = await t.http
      .post(`/api/v1/imports/${res.body.id}/confirm`)
      .set(auth(token))
      .expect(409);
    expect(late.body.error.code).toBe('IMPORT_EXPIRED');
  });
});
