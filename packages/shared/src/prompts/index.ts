import { daysBetween } from '../timezone.js';
import type { Goal, Level } from '../constants.js';
import { sizeTargets } from './size.js';
import { buildPromptV1 } from './v1.js';

export { sizeTargets, type Range, type SizeTargets } from './size.js';
export { CSV_HEADER, cleanInline } from './v1.js';

export const PROMPT_VERSIONS = ['v1'] as const;
export type PromptVersion = (typeof PROMPT_VERSIONS)[number];
/** The version new prompts use. */
export const CURRENT_PROMPT_VERSION: PromptVersion = 'v1';

export interface PathPromptInput {
  subject: string;
  goal: Goal;
  level: Level;
  minutesPerDay: number;
  targetDate: string | null;
  notes: string | null;
}

/**
 * The prompt the learner pastes into an AI tool.
 * @param today the learner's local date ("YYYY-MM-DD"), for the target-date scaling.
 */
export function buildPrompt(
  path: PathPromptInput,
  today: string,
  version: PromptVersion = CURRENT_PROMPT_VERSION,
): string {
  const daysUntilTarget = path.targetDate ? daysBetween(today, path.targetDate) : undefined;
  const size = sizeTargets({
    level: path.level,
    minutesPerDay: path.minutesPerDay,
    daysUntilTarget,
  });
  switch (version) {
    case 'v1':
      return buildPromptV1({ ...path, size });
  }
}
