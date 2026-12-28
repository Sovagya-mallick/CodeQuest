import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type AnswerRequest,
  type AnswerResult,
  type AnswerResultKind,
  type CardView,
  checkAnswer,
  type CompletionResult,
  isCorrectResult,
  type ItemType,
  LEARNING_RULES,
  lessonOutcome,
  localDateString,
  planCheckpoint,
  planLesson,
  type PlanStep,
  scorePercent,
  SESSION_ERROR_CODES as E,
  SESSION_LIMITS,
  type SessionKind,
  type SessionState,
  type SessionStatus,
  type Unlocked,
} from '@codequest/shared';
import { type Item, Prisma, type StudySession } from '@codequest/db';
import { apiError } from '../common/api-error.js';
import { uuid7 } from '../common/uuid7.js';
import { PrismaService } from '../database/prisma.service.js';
import { StatsService } from '../stats/stats.service.js';

type Tx = Prisma.TransactionClient;
type CardItem = Pick<Item, 'id' | 'type' | 'question' | 'options' | 'answer' | 'explanation'>;

const CARD_ITEM = {
  id: true,
  type: true,
  question: true,
  options: true,
  answer: true,
  explanation: true,
} as const;
const CORRECT_RESULTS: AnswerResultKind[] = ['correct', 'almost', 'knew'];

const notFound = (what: string) =>
  apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} not found.`);
const planOf = (s: Pick<StudySession, 'plan'>) => s.plan as unknown as PlanStep[];
const asJson = (v: unknown) => v as Prisma.InputJsonValue;
/** `@db.Date` columns travel as UTC midnight. */
const toDbDate = (day: string) => new Date(`${day}T00:00:00Z`);
const fromDbDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function toCard(step: PlanStep, item: CardItem): CardView {
  if (step.mode === 'learn') {
    return { mode: 'learn', itemId: item.id, title: item.question, body: item.answer };
  }
  const retry = step.retryOf !== undefined;
  switch (item.type) {
    case 'mcq':
      return {
        mode: 'question',
        itemId: item.id,
        type: 'mcq',
        question: item.question,
        options: (item.options as string[] | null) ?? [],
        retry,
      };
    case 'flashcard':
      return {
        mode: 'question',
        itemId: item.id,
        type: 'flashcard',
        front: item.question,
        back: item.answer,
        retry,
      };
    default:
      return {
        mode: 'question',
        itemId: item.id,
        type: item.type as 'true_false' | 'fill_blank',
        question: item.question,
        retry,
      };
  }
}

/** The correct answer as the learner should read it. */
export function displayAnswer(item: CardItem): string | null {
  switch (item.type) {
    case 'mcq': {
      const options = (item.options as string[] | null) ?? [];
      return options[item.answer.charCodeAt(0) - 65] ?? item.answer;
    }
    case 'true_false':
      return item.answer === 'TRUE' ? 'True' : 'False';
    case 'fill_blank':
      return item.answer.split('|')[0]!.trim();
    case 'flashcard':
      return item.answer;
    default:
      return null;
  }
}

/**
 * Lesson and checkpoint sessions (LLD sections 6.1–6.4 and 10.2). The server
 * holds the plan and grades every answer; the client only ever sees the
 * current card.
 */
@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stats: StatsService,
  ) {}

  // ─── starting ──────────────────────────────────────────────────────────────

  async startLesson(userId: string, sectionId: string): Promise<SessionState> {
    const db = this.prisma.client;
    const section = await db.section.findFirst({
      where: { id: sectionId, path: { ownerId: userId } },
      select: { id: true, pathId: true, title: true, path: { select: { status: true } } },
    });
    if (!section) throw notFound('Lesson');
    this.assertPathActive(section.path.status);
    const progress = await db.sectionProgress.findUnique({
      where: { userId_sectionId: { userId, sectionId } },
      select: { completedAt: true },
    });
    if (!progress) {
      throw apiError(
        HttpStatus.CONFLICT,
        E.SECTION_LOCKED,
        'Finish the lessons before this one to unlock it.',
      );
    }

    const items = await db.item.findMany({
      where: { sectionId },
      orderBy: { position: 'asc' },
      select: { id: true, type: true },
    });
    const questionIds = items.filter((i) => i.type !== 'note').map((i) => i.id);
    const correct = await db.sessionAnswer.groupBy({
      by: ['itemId'],
      where: {
        itemId: { in: questionIds },
        isRetry: false,
        result: { in: CORRECT_RESULTS },
        session: { userId },
      },
      _count: { _all: true },
    });
    const correctBy = new Map(correct.map((c) => [c.itemId, c._count._all]));

    const id = uuid7();
    const plan = planLesson({
      notes: items.filter((i) => i.type === 'note'),
      questions: questionIds.map((qid) => ({ id: qid, correctCount: correctBy.get(qid) ?? 0 })),
      isReplay: progress.completedAt !== null,
      seed: id,
    });
    const session = await this.create(userId, {
      id,
      kind: 'lesson',
      pathId: section.pathId,
      sectionId,
      plan,
    });
    return this.toState(session, section.title);
  }

  async startCheckpoint(userId: string, topicId: string): Promise<SessionState> {
    const db = this.prisma.client;
    const topic = await db.topic.findFirst({
      where: { id: topicId, path: { ownerId: userId } },
      select: { id: true, pathId: true, title: true, path: { select: { status: true } } },
    });
    if (!topic) throw notFound('Checkpoint');
    this.assertPathActive(topic.path.status);
    const [total, completed] = await Promise.all([
      db.section.count({ where: { topicId } }),
      db.sectionProgress.count({
        where: { userId, completedAt: { not: null }, section: { topicId } },
      }),
    ]);
    if (completed < total) {
      throw apiError(
        HttpStatus.CONFLICT,
        E.CHECKPOINT_LOCKED,
        `Finish every lesson in ${topic.title} to unlock the checkpoint.`,
      );
    }
    const questions = await db.item.findMany({
      where: { section: { topicId }, type: { not: 'note' } },
      select: {
        id: true,
        difficulty: true,
        section: { select: { subtopic: { select: { position: true } } } },
      },
    });
    const id = uuid7();
    const plan = planCheckpoint({
      questions: questions.map((q) => ({
        id: q.id,
        difficulty: q.difficulty,
        subtopicPosition: q.section.subtopic.position,
      })),
      seed: id,
    });
    const session = await this.create(userId, {
      id,
      kind: 'checkpoint',
      pathId: topic.pathId,
      topicId,
      plan,
    });
    return this.toState(session, checkpointTitle(topic.title));
  }

  /** Starting a session abandons the learner's other active session of the same kind. */
  private create(
    userId: string,
    data: {
      id: string;
      kind: SessionKind;
      pathId: string;
      sectionId?: string;
      topicId?: string;
      plan: PlanStep[];
    },
  ): Promise<StudySession> {
    return this.prisma.client.$transaction(async (tx) => {
      // Serializes parallel starts, so the one-active-session index never trips.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      await tx.studySession.updateMany({
        where: { userId, kind: data.kind, status: 'active' },
        data: { status: 'abandoned' },
      });
      const now = new Date();
      return tx.studySession.create({
        data: {
          ...data,
          userId,
          plan: asJson(data.plan),
          startedAt: now,
          expiresAt: new Date(now.getTime() + SESSION_LIMITS.sessionTtlMs),
        },
      });
    });
  }

  // ─── reading ───────────────────────────────────────────────────────────────

  async get(userId: string, sessionId: string): Promise<SessionState> {
    const session = await this.findOwned(userId, sessionId);
    await this.expireIfDue(session);
    return this.toState(session, await this.titleOf(session));
  }

  // ─── answering ─────────────────────────────────────────────────────────────

  async answer(userId: string, sessionId: string, body: AnswerRequest): Promise<AnswerResult> {
    await this.expireIfDue(await this.findOwned(userId, sessionId));

    return this.prisma.client.$transaction(async (tx) => {
      const s = await this.lock(tx, userId, sessionId);
      const plan = planOf(s);

      // A repeated submission (double tap, network retry): answer it again from what was stored.
      if (body.step < s.cursor) {
        const stored = await tx.sessionAnswer.findUnique({
          where: { sessionId_step: { sessionId, step: body.step } },
        });
        const step = plan[body.step];
        if (!stored || !step) throw this.outOfOrder();
        const item = await tx.item.findUniqueOrThrow({
          where: { id: step.itemId },
          select: CARD_ITEM,
        });
        const retryAdded = plan.some((p) => p.retryOf === body.step);
        return this.answerResult(
          tx,
          s,
          plan,
          body.step,
          item,
          stored.result as AnswerResultKind,
          retryAdded,
        );
      }

      if (s.status !== 'active') throw this.notActive();
      if (body.step !== s.cursor || s.cursor >= plan.length) throw this.outOfOrder();

      const step = plan[s.cursor]!;
      const item = await tx.item.findUnique({ where: { id: step.itemId }, select: CARD_ITEM });
      if (!item)
        throw apiError(HttpStatus.GONE, E.SESSION_EXPIRED, 'This lesson changed. Start it again.');

      const given = this.validateAnswer(step, item, body);
      const result: AnswerResultKind =
        step.mode === 'learn'
          ? 'seen'
          : checkAnswer(
              { type: item.type as ItemType, answer: item.answer },
              given,
              body.selfRating,
            );
      const isRetry = step.retryOf !== undefined;
      const graded = step.mode === 'question' && !isRetry;
      const correct = graded && isCorrectResult(result);
      // A wrong first try comes back once at the end; retries are never retried.
      const retryAdded = graded && !correct;
      const nextPlan: PlanStep[] = retryAdded
        ? [...plan, { itemId: item.id, mode: 'question', retryOf: s.cursor }]
        : plan;

      await tx.sessionAnswer.create({
        data: {
          id: uuid7(),
          sessionId,
          itemId: item.id,
          step: s.cursor,
          givenAnswer: given,
          result,
          isRetry,
          timeMs: body.timeMs ?? null,
        },
      });
      const updated = await tx.studySession.update({
        where: { id: sessionId },
        data: {
          cursor: s.cursor + 1,
          plan: asJson(nextPlan),
          gradedCount: { increment: graded ? 1 : 0 },
          correctCount: { increment: correct ? 1 : 0 },
        },
      });
      return this.answerResult(tx, updated, nextPlan, s.cursor, item, result, retryAdded);
    });
  }

  /** Checks the answer has the shape the item needs; returns what to store. */
  private validateAnswer(step: PlanStep, item: CardItem, body: AnswerRequest): string | null {
    if (step.mode === 'learn') return null;
    const invalid = (message: string) =>
      apiError(HttpStatus.BAD_REQUEST, E.ANSWER_INVALID, message);
    const answer = body.answer?.trim() ?? null;
    switch (item.type) {
      case 'mcq': {
        const count = ((item.options as string[] | null) ?? []).length;
        const letter = answer?.toUpperCase() ?? '';
        const index = letter.length === 1 ? letter.charCodeAt(0) - 65 : -1;
        if (index < 0 || index >= count)
          throw invalid(`Answer with a letter from A to ${String.fromCharCode(64 + count)}.`);
        return letter;
      }
      case 'true_false': {
        const value = answer?.toUpperCase();
        if (value !== 'TRUE' && value !== 'FALSE') throw invalid('Answer with TRUE or FALSE.');
        return value;
      }
      case 'fill_blank':
        if (answer === null) throw invalid('Type an answer.');
        return answer;
      case 'flashcard':
        if (!body.selfRating) throw invalid('Say whether you knew it (selfRating).');
        return null;
      default:
        return null;
    }
  }

  private async answerResult(
    tx: Tx,
    s: StudySession,
    plan: PlanStep[],
    answeredStep: number,
    item: CardItem,
    result: AnswerResultKind,
    retryAdded: boolean,
  ): Promise<AnswerResult> {
    const isQuestion = plan[answeredStep]?.mode === 'question';
    return {
      answeredStep,
      result,
      correctAnswer: isQuestion ? displayAnswer(item) : null,
      explanation: isQuestion ? item.explanation : null,
      retryAdded,
      heartsLeft: s.heartsLeft,
      next: s.status === 'active' ? await this.cardAt(tx, plan, s.cursor) : null,
      step: s.cursor,
      totalSteps: plan.length,
    };
  }

  // ─── completing ────────────────────────────────────────────────────────────

  async complete(userId: string, sessionId: string): Promise<CompletionResult> {
    return this.prisma.client.$transaction(
      async (tx) => {
        // Lock order everywhere: user row, then session rows (startLesson abandons
        // sessions while holding the user lock), so the two can never deadlock.
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
        const s = await this.lock(tx, userId, sessionId);
        // A second /complete waits for the lock, then returns the stored result.
        if (s.status === 'completed' && s.result) return s.result as unknown as CompletionResult;
        if (s.status !== 'active') throw this.notActive();
        if (s.cursor < planOf(s).length) {
          throw apiError(HttpStatus.CONFLICT, E.SESSION_NOT_FINISHED, 'Answer every card first.');
        }

        const user = await tx.user.findUniqueOrThrow({
          where: { id: userId },
          select: { timezone: true },
        });
        // The day the session started counts, so a lesson begun at 23:58 belongs to that day.
        const today = localDateString(user.timezone, s.startedAt);
        const score = scorePercent(s.correctCount, s.gradedCount);
        const base = {
          sessionId: s.id,
          kind: s.kind as SessionKind,
          pathId: s.pathId,
          score,
          correct: s.correctCount,
          graded: s.gradedCount,
        };
        const progress =
          s.kind === 'lesson'
            ? await this.completeLesson(tx, userId, s.sectionId!, score, today)
            : await this.completeCheckpoint(tx, userId, s, score);
        const rewards = await this.stats.award(
          tx,
          userId,
          { id: s.id, kind: base.kind },
          score,
          today,
        );
        const result: CompletionResult = { ...base, ...progress, ...rewards };

        await tx.studySession.update({
          where: { id: s.id },
          data: {
            status: 'completed',
            score,
            xpEarned: rewards.xp.total,
            completedAt: new Date(),
            result: asJson(result),
          },
        });
        return result;
      },
      { timeout: 20_000 },
    );
  }

  private async completeLesson(
    tx: Tx,
    userId: string,
    sectionId: string,
    score: number,
    today: string,
  ) {
    const section = await tx.section.findUniqueOrThrow({
      where: { id: sectionId },
      select: { id: true, pathId: true, topicId: true, pathOrder: true },
    });
    const key = { userId_sectionId: { userId, sectionId } };
    const progress = await tx.sectionProgress.findUnique({ where: key });
    const outcome = lessonOutcome(
      {
        completed: progress?.completedAt != null,
        crowns: progress?.crowns ?? 0,
        lastCrownOn: fromDbDate(progress?.lastCrownOn ?? null),
      },
      score,
      today,
    );
    const changes = {
      attempts: (progress?.attempts ?? 0) + 1,
      bestScore: Math.max(progress?.bestScore ?? 0, score),
      crowns: outcome.crowns,
      lastCrownOn: outcome.lastCrownOn ? toDbDate(outcome.lastCrownOn) : null,
      ...(outcome.firstCompletion ? { completedAt: new Date() } : {}),
    };
    await tx.sectionProgress.upsert({
      where: key,
      update: changes,
      create: { userId, sectionId, pathId: section.pathId, ...changes },
    });

    const unlocked: Unlocked[] = [];
    if (outcome.passed) {
      const next = await tx.section.findUnique({
        where: { pathId_pathOrder: { pathId: section.pathId, pathOrder: section.pathOrder + 1 } },
        select: { id: true, topicId: true },
      });
      if (next && next.topicId === section.topicId) {
        const { count } = await tx.sectionProgress.createMany({
          data: [{ userId, sectionId: next.id, pathId: section.pathId }],
          skipDuplicates: true,
        });
        if (count) unlocked.push({ type: 'section', id: next.id });
      } else if (outcome.firstCompletion) {
        // The topic's last lesson: its checkpoint opens.
        const [total, done, topic] = await Promise.all([
          tx.section.count({ where: { topicId: section.topicId } }),
          tx.sectionProgress.count({
            where: { userId, completedAt: { not: null }, section: { topicId: section.topicId } },
          }),
          tx.topicProgress.findUnique({
            where: { userId_topicId: { userId, topicId: section.topicId } },
            select: { checkpointPassedAt: true },
          }),
        ]);
        if (done >= total && !topic?.checkpointPassedAt) {
          unlocked.push({ type: 'checkpoint', topicId: section.topicId });
        }
      }
    }
    return {
      passed: outcome.passed,
      crowns: outcome.crowns,
      crownGained: outcome.crownGained,
      firstCompletion: outcome.firstCompletion,
      unlocked,
      pathCompleted: false,
    };
  }

  private async completeCheckpoint(tx: Tx, userId: string, s: StudySession, score: number) {
    const topicId = s.topicId!;
    const passed = score >= LEARNING_RULES.passScorePercent;
    const key = { userId_topicId: { userId, topicId } };
    const before = await tx.topicProgress.findUnique({ where: key });
    const checkpointPassedAt = before?.checkpointPassedAt ?? (passed ? new Date() : null);
    const bestScore = Math.max(before?.bestScore ?? 0, score);
    await tx.topicProgress.upsert({
      where: key,
      update: { checkpointPassedAt, bestScore },
      create: { userId, topicId, checkpointPassedAt, bestScore },
    });

    const unlocked: Unlocked[] = [];
    let pathCompleted = false;
    if (passed) {
      const topic = await tx.topic.findUniqueOrThrow({
        where: { id: topicId },
        select: { position: true },
      });
      const nextTopic = await tx.topic.findFirst({
        where: { pathId: s.pathId, position: { gt: topic.position } },
        orderBy: { position: 'asc' },
        select: { id: true },
      });
      if (nextTopic) {
        const first = await tx.section.findFirst({
          where: { topicId: nextTopic.id },
          orderBy: { pathOrder: 'asc' },
          select: { id: true },
        });
        if (first) {
          const { count } = await tx.sectionProgress.createMany({
            data: [{ userId, sectionId: first.id, pathId: s.pathId }],
            skipDuplicates: true,
          });
          if (count) unlocked.push({ type: 'section', id: first.id });
        }
      } else {
        const [topics, passedTopics] = await Promise.all([
          tx.topic.count({ where: { pathId: s.pathId } }),
          tx.topicProgress.count({
            where: { userId, checkpointPassedAt: { not: null }, topic: { pathId: s.pathId } },
          }),
        ]);
        pathCompleted = passedTopics >= topics;
      }
    }
    return {
      passed,
      crowns: null,
      crownGained: false,
      firstCompletion: false,
      unlocked,
      pathCompleted,
    };
  }

  // ─── abandoning ────────────────────────────────────────────────────────────

  async abandon(userId: string, sessionId: string): Promise<void> {
    const session = await this.findOwned(userId, sessionId);
    if (session.status !== 'active') return;
    await this.prisma.client.studySession.updateMany({
      where: { id: sessionId, status: 'active' },
      data: { status: 'abandoned' },
    });
  }

  // ─── helpers ───────────────────────────────────────────────────────────────

  private assertPathActive(status: string) {
    if (status !== 'active') {
      throw apiError(
        HttpStatus.CONFLICT,
        E.PATH_NOT_ACTIVE,
        status === 'archived'
          ? 'Restore this path to keep learning.'
          : 'Finish setting up this path first.',
      );
    }
  }

  private async findOwned(userId: string, sessionId: string): Promise<StudySession> {
    const session = await this.prisma.client.studySession.findFirst({
      where: { id: sessionId, userId, kind: { in: ['lesson', 'checkpoint'] } },
    });
    if (!session) throw notFound('Session');
    return session;
  }

  /** Locks the session row for the rest of the transaction. */
  private async lock(tx: Tx, userId: string, sessionId: string): Promise<StudySession> {
    await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${sessionId}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
    const s = await tx.studySession.findFirst({ where: { id: sessionId, userId } });
    if (!s) throw notFound('Session');
    return s;
  }

  /** An active session past its 2 hours becomes abandoned (410 SESSION_EXPIRED). */
  private async expireIfDue(session: StudySession): Promise<void> {
    if (session.status !== 'active' || session.expiresAt > new Date()) return;
    await this.prisma.client.studySession.updateMany({
      where: { id: session.id, status: 'active' },
      data: { status: 'abandoned' },
    });
    throw apiError(HttpStatus.GONE, E.SESSION_EXPIRED, 'This lesson timed out. Start it again.');
  }

  private async titleOf(s: StudySession): Promise<string> {
    const db = this.prisma.client;
    if (s.sectionId) {
      const section = await db.section.findUnique({
        where: { id: s.sectionId },
        select: { title: true },
      });
      return section?.title ?? 'Lesson';
    }
    const topic = s.topicId
      ? await db.topic.findUnique({ where: { id: s.topicId }, select: { title: true } })
      : null;
    return checkpointTitle(topic?.title ?? '');
  }

  private async cardAt(tx: Tx | PrismaService['client'], plan: PlanStep[], step: number) {
    const planStep = plan[step];
    if (!planStep) return null;
    const item = await tx.item.findUnique({ where: { id: planStep.itemId }, select: CARD_ITEM });
    return item ? toCard(planStep, item) : null;
  }

  private async toState(s: StudySession, title: string): Promise<SessionState> {
    const plan = planOf(s);
    return {
      id: s.id,
      kind: s.kind as SessionKind,
      status: s.status as SessionStatus,
      pathId: s.pathId,
      sectionId: s.sectionId,
      topicId: s.topicId,
      title,
      step: s.cursor,
      totalSteps: plan.length,
      heartsLeft: s.heartsLeft,
      current: s.status === 'active' ? await this.cardAt(this.prisma.client, plan, s.cursor) : null,
      result: (s.result as unknown as CompletionResult | null) ?? null,
    };
  }

  private notActive() {
    return apiError(HttpStatus.CONFLICT, E.SESSION_NOT_ACTIVE, 'This session has ended.');
  }

  private outOfOrder() {
    return apiError(
      HttpStatus.CONFLICT,
      E.STEP_OUT_OF_ORDER,
      'That card was already answered. Reload the lesson.',
    );
  }
}

const checkpointTitle = (topic: string) => `Checkpoint: ${topic}`;
