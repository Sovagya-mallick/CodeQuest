// How big a roadmap the prompt asks for (LLD section 4.2).
import type { Level } from '../constants.js';

export type Range = readonly [min: number, max: number];

export interface SizeTargets {
  topics: Range;
  subtopicsPerTopic: Range;
  sectionsPerSubtopic: Range;
  itemsPerSection: Range;
}

const BASE_TOPICS: Record<Level, Range> = {
  beginner: [6, 8],
  intermediate: [8, 10],
  advanced: [10, 12],
};

/**
 * @param daysUntilTarget days until the learner's target date, or undefined for none.
 *   A close date asks for fewer topics so the plan is realistic.
 */
export function sizeTargets(p: {
  level: Level;
  minutesPerDay: number;
  daysUntilTarget?: number;
}): SizeTargets {
  const days = p.daysUntilTarget ?? 90;
  const scale = days < 30 ? 0.6 : days < 60 ? 0.8 : 1;
  const [min, max] = BASE_TOPICS[p.level];
  return {
    topics: [Math.max(3, Math.round(min * scale)), Math.max(3, Math.round(max * scale))],
    subtopicsPerTopic: [3, 5],
    sectionsPerSubtopic: [2, 4],
    itemsPerSection: p.minutesPerDay <= 10 ? [5, 7] : [6, 10],
  };
}
