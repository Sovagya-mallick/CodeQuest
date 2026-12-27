// Request and response schemas for onboarding and paths (LLD section 10.2).
import { z } from 'zod';
import {
  FIELD_LIMITS,
  GOALS,
  type Goal,
  LEVELS,
  type Level,
  MINUTES_PER_DAY,
  type MinutesPerDay,
  type PathStatus,
} from '../constants.js';
import type { PromptVersion } from '../prompts/index.js';

/** "YYYY-MM-DD" that is a real calendar date. */
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date.')
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
  }, 'Not a real date.');

/** How far ahead a target date may be. */
export const MAX_TARGET_DAYS = 3 * 365;

export const onboardingRequestSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters.')
    .max(FIELD_LIMITS.title, `Use ${FIELD_LIMITS.title} characters or fewer.`),
  goal: z.enum(GOALS, 'Choose a goal.'),
  level: z.enum(LEVELS, 'Choose a level.'),
  minutesPerDay: z
    .number()
    .int()
    .refine((v): v is MinutesPerDay => (MINUTES_PER_DAY as readonly number[]).includes(v), {
      message: `Choose one of ${MINUTES_PER_DAY.join(', ')} minutes.`,
    }),
  /** Checked against the learner's local "today" by the API. */
  targetDate: isoDateSchema.nullish(),
  notes: z
    .string()
    .trim()
    .max(FIELD_LIMITS.pathNotes, `Use ${FIELD_LIMITS.pathNotes} characters or fewer.`)
    .nullish()
    .transform((v) => (v ? v : null)),
});
export type OnboardingRequest = z.input<typeof onboardingRequestSchema>;
export type OnboardingInput = z.output<typeof onboardingRequestSchema>;

export interface OnboardingResponse {
  pathId: string;
}

/** A path in lists and page headers. */
export interface PathSummary {
  id: string;
  subject: string;
  goal: Goal;
  level: Level;
  minutesPerDay: MinutesPerDay;
  targetDate: string | null;
  notes: string | null;
  status: PathStatus;
  topicCount: number;
  sectionCount: number;
  questionCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface PathPromptResponse {
  promptVersion: PromptVersion;
  prompt: string;
  path: PathSummary;
}

export const PATH_ERROR_CODES = {
  pathLimitReached: 'PATH_LIMIT_REACHED',
  targetDateInvalid: 'TARGET_DATE_INVALID',
} as const;
