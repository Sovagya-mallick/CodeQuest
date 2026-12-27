// Values that must stay identical across web, api, worker and the database.
// See docs/LLD.md for where each one comes from.

/** Item (card) types a CSV row can have. LLD section 3.2. */
export const ITEM_TYPES = ['note', 'mcq', 'true_false', 'fill_blank', 'flashcard'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

/** Learning goal chosen during onboarding. LLD section 3.2. */
export const GOALS = ['exam', 'interview', 'job', 'school', 'hobby', 'other'] as const;
export type Goal = (typeof GOALS)[number];

/** How each goal is described in the prompt and the UI. */
export const GOAL_LABELS: Record<Goal, string> = {
  exam: 'Pass an exam',
  interview: 'Crack an interview',
  job: 'Grow at work',
  school: 'Keep up in class',
  hobby: 'Learn for fun',
  other: 'General learning',
};

/** Self-reported level chosen during onboarding. */
export const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type Level = (typeof LEVELS)[number];

/** Minutes per day the learner can study. */
export const MINUTES_PER_DAY = [5, 10, 15, 20, 30] as const;
export type MinutesPerDay = (typeof MINUTES_PER_DAY)[number];

/** Daily XP goals. */
export const DAILY_GOALS_XP = [10, 20, 50, 100] as const;
export type DailyGoalXp = (typeof DAILY_GOALS_XP)[number];

/** Suggested daily goal for each minutes-per-day choice. LLD section 4.1. */
export const SUGGESTED_DAILY_GOAL: Record<MinutesPerDay, DailyGoalXp> = {
  5: 10,
  10: 20,
  15: 50,
  20: 50,
  30: 100,
};

/** CSV import limits. LLD sections 3.7 and 5.1. */
export const IMPORT_LIMITS = {
  maxFileBytes: 5 * 1024 * 1024,
  inlineProcessingMaxBytes: 512 * 1024,
  maxRows: 5_000,
  maxIssuesStored: 200,
  maxImportsPerDay: 20,
} as const;

/** Maximum characters per field. LLD section 3.7. */
export const FIELD_LIMITS = {
  title: 120,
  question: 500,
  option: 200,
  noteBody: 2_000,
  answer: 200,
  /** Onboarding "anything to focus on?" text. */
  pathNotes: 500,
  explanation: 1_000,
  reportDetails: 1_000,
} as const;

/** Learning engine rules. LLD section 6. */
export const LEARNING_RULES = {
  passScorePercent: 70,
  /** Non-archived paths (drafts included) per learner. LLD section 4.1. */
  maxActivePathsPerUser: 10,
  maxStreakFreezes: 2,
  maxHearts: 5,
} as const;

/** Path lifecycle. LLD section 3.2. */
export const PATH_STATUSES = ['draft', 'active', 'archived'] as const;
export type PathStatus = (typeof PATH_STATUSES)[number];

/** BullMQ queue names (LLD section 11.2). */
export const QUEUES = {
  system: 'system',
  imports: 'imports',
} as const;
