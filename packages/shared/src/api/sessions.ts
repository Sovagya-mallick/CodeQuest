// Lesson and checkpoint sessions (LLD section 10.2, "Sessions").
import { z } from 'zod';
import type { AnswerResultKind } from '../learning/check.js';

export type SessionKind = 'lesson' | 'checkpoint';
export type SessionStatus = 'active' | 'completed' | 'abandoned';

/**
 * What the player shows for one step. The correct answer of a question is
 * never in here (only in AnswerResult, after answering); a flashcard's back is,
 * because flashcards are self-rated.
 */
export type CardView =
  | { mode: 'learn'; itemId: string; title: string; body: string }
  | {
      mode: 'question';
      itemId: string;
      type: 'mcq';
      question: string;
      /** Option texts; answer with the letter, 'A' for the first. */
      options: string[];
      retry: boolean;
    }
  | {
      mode: 'question';
      itemId: string;
      type: 'true_false' | 'fill_blank';
      question: string;
      retry: boolean;
    }
  | {
      mode: 'question';
      itemId: string;
      type: 'flashcard';
      front: string;
      back: string;
      retry: boolean;
    };

export interface SessionState {
  id: string;
  kind: SessionKind;
  status: SessionStatus;
  pathId: string;
  /** The lesson's section (lessons) or the checkpoint's topic (checkpoints). */
  sectionId: string | null;
  topicId: string | null;
  /** Section title, or "Checkpoint: <topic>". */
  title: string;
  /** The step to answer next (0-based). Equals totalSteps when every step is done. */
  step: number;
  /** Grows by one for each retry of a wrong answer. */
  totalSteps: number;
  /** Always null until hearts arrive (P2). */
  heartsLeft: number | null;
  /** null when every step is done: call /complete. */
  current: CardView | null;
  /** The stored result once the session is completed. */
  result: CompletionResult | null;
}

export interface AnswerResult {
  /** The step that was answered. */
  answeredStep: number;
  result: AnswerResultKind;
  /** Display text: mcq the option text, true_false "True"/"False", fill_blank the first accepted answer. */
  correctAnswer: string | null;
  explanation: string | null;
  /** A retry of this item was added to the end of the lesson. */
  retryAdded: boolean;
  heartsLeft: number | null;
  next: CardView | null;
  step: number;
  totalSteps: number;
}

export type Unlocked = { type: 'section'; id: string } | { type: 'checkpoint'; topicId: string };

export interface CompletionResult {
  sessionId: string;
  kind: SessionKind;
  pathId: string;
  /** Percent of first-try answers that were right. */
  score: number;
  passed: boolean;
  correct: number;
  graded: number;
  /** Lesson: the section's crowns after this lesson. Checkpoint: null. */
  crowns: number | null;
  crownGained: boolean;
  /** The section was completed for the first time (lessons only). */
  firstCompletion: boolean;
  unlocked: Unlocked[];
  /** Every section completed and every checkpoint passed. */
  pathCompleted: boolean;
  /** XP paid for this session (once; a repeated /complete returns the same numbers). */
  xp: { total: number; breakdown: Array<{ label: string; amount: number }> };
  streak: {
    current: number;
    longest: number;
    /** Today counted for the first time. */ extended: boolean;
  };
  dailyGoal: { xp: number; goal: number; /** This session crossed the goal. */ metNow: boolean };
}

export const answerRequestSchema = z
  .object({
    step: z.int().min(0),
    /** mcq: 'A'..'D'; true_false: 'TRUE'/'FALSE'; fill_blank: the typed text. */
    answer: z.string().max(500).nullish(),
    selfRating: z.enum(['knew', 'didnt_know']).nullish(),
    timeMs: z.int().min(0).max(86_400_000).nullish(),
  })
  .strict();
export type AnswerRequest = z.infer<typeof answerRequestSchema>;

export const SESSION_ERROR_CODES = {
  PATH_NOT_ACTIVE: 'PATH_NOT_ACTIVE',
  SECTION_LOCKED: 'SECTION_LOCKED',
  CHECKPOINT_LOCKED: 'CHECKPOINT_LOCKED',
  SESSION_NOT_ACTIVE: 'SESSION_NOT_ACTIVE',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  STEP_OUT_OF_ORDER: 'STEP_OUT_OF_ORDER',
  ANSWER_INVALID: 'ANSWER_INVALID',
  SESSION_NOT_FINISHED: 'SESSION_NOT_FINISHED',
} as const;
