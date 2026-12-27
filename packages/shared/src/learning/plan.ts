// Session planning (LLD section 6.2): which items a lesson or checkpoint asks,
// in which order. Deterministic for a given seed (the session id).

export type PlanMode = 'learn' | 'question';
export interface PlanStep {
  itemId: string;
  mode: PlanMode;
  /** Set on a retry step: the step whose wrong answer it repeats. */
  retryOf?: number;
}

export const SESSION_LIMITS = {
  lessonQuestions: 12,
  replayQuestions: 10,
  checkpointQuestions: 15,
  /** started_at + 2 hours (LLD section 3.4). */
  sessionTtlMs: 2 * 60 * 60 * 1000,
} as const;

/** FNV-1a hash of the seed → mulberry32, a small seeded random generator. */
export function seededRandom(seed: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates with a seeded generator; returns a new array. */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export interface LessonPlanInput {
  /** The section's notes, in CSV order. */
  notes: Array<{ id: string }>;
  /** The section's questions, with how often the learner answered each correctly before. */
  questions: Array<{ id: string; correctCount: number }>;
  /** True when the section is already completed: questions first, notes as a recap. */
  isReplay: boolean;
  seed: string;
}

export function planLesson({ notes, questions, isReplay, seed }: LessonPlanInput): PlanStep[] {
  const random = seededRandom(seed);
  const cap = isReplay ? SESSION_LIMITS.replayQuestions : SESSION_LIMITS.lessonQuestions;
  let chosen = questions;
  if (questions.length > cap) {
    // Fewest previous correct answers first; a random order among equals.
    chosen = shuffle(questions, random)
      .sort((a, b) => a.correctCount - b.correctCount)
      .slice(0, cap);
  }
  const questionSteps = shuffle(chosen, random).map((q): PlanStep => ({
    itemId: q.id,
    mode: 'question',
  }));
  const noteSteps = notes.map((n): PlanStep => ({ itemId: n.id, mode: 'learn' }));
  return isReplay ? [...questionSteps, ...noteSteps] : [...noteSteps, ...questionSteps];
}

export interface CheckpointPlanInput {
  /** Every question of the topic; `subtopicPosition` orders the round-robin. */
  questions: Array<{ id: string; subtopicPosition: number; difficulty: number }>;
  seed: string;
}

/** 15 questions spread evenly across the topic's subtopics, harder ones first. */
export function planCheckpoint({ questions, seed }: CheckpointPlanInput): PlanStep[] {
  const random = seededRandom(seed);
  const bySubtopic = new Map<number, Array<{ id: string; difficulty: number }>>();
  for (const q of questions) {
    const list = bySubtopic.get(q.subtopicPosition) ?? [];
    list.push(q);
    bySubtopic.set(q.subtopicPosition, list);
  }
  const queues = [...bySubtopic.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, list]) => shuffle(list, random).sort((a, b) => b.difficulty - a.difficulty));
  const picked: string[] = [];
  while (picked.length < SESSION_LIMITS.checkpointQuestions && queues.some((q) => q.length)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next) picked.push(next.id);
      if (picked.length === SESSION_LIMITS.checkpointQuestions) break;
    }
  }
  return shuffle(picked, random).map((itemId): PlanStep => ({ itemId, mode: 'question' }));
}

/** Percent of first-try graded questions answered correctly, rounded. */
export const scorePercent = (correct: number, graded: number) =>
  graded === 0 ? 100 : Math.round((100 * correct) / graded);
