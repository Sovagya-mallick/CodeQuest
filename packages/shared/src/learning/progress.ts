// What a finished lesson does to the section's progress (LLD sections 6.1 and 6.4).
import { LEARNING_RULES } from '../constants.js';

export const CROWN_RULES = {
  /** Score needed on a replay to gain crown 2 or 3. */
  replayScorePercent: 90,
  maxCrowns: 3,
} as const;

export interface SectionProgressState {
  completed: boolean;
  crowns: number;
  /** "YYYY-MM-DD" of the last crown gain, in the learner's time zone. */
  lastCrownOn: string | null;
}

export interface LessonOutcome {
  passed: boolean;
  /** The section was not completed before this lesson. */
  firstCompletion: boolean;
  crowns: number;
  crownGained: boolean;
  lastCrownOn: string | null;
}

/**
 * 1 crown on completion (score ≥ 70%); crowns 2 and 3 for replays scoring
 * ≥ 90%, at most one crown per section per local day.
 */
export function lessonOutcome(
  before: SectionProgressState,
  score: number,
  today: string,
): LessonOutcome {
  const passed = score >= LEARNING_RULES.passScorePercent;
  const same = {
    passed,
    firstCompletion: false,
    crowns: before.crowns,
    crownGained: false,
    lastCrownOn: before.lastCrownOn,
  };
  if (!passed) return same;
  if (!before.completed) {
    const crowns = Math.max(before.crowns, 1);
    return {
      passed,
      firstCompletion: true,
      crowns,
      crownGained: crowns > before.crowns,
      lastCrownOn: crowns > before.crowns ? today : before.lastCrownOn,
    };
  }
  if (
    score >= CROWN_RULES.replayScorePercent &&
    before.crowns < CROWN_RULES.maxCrowns &&
    before.lastCrownOn !== today
  ) {
    return { ...same, crowns: before.crowns + 1, crownGained: true, lastCrownOn: today };
  }
  return same;
}
