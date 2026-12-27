// The path view (LLD sections 6.1 and 10.3): structure + the learner's progress
// → which lessons are locked, unlocked or completed, and what to do next.
import { z } from 'zod';
import { FIELD_LIMITS, type PathStatus } from '../constants.js';
import type { PathSummary } from './paths.js';

export type SectionState = 'locked' | 'unlocked' | 'completed';

export interface PathTreeSection {
  id: string;
  position: number;
  /** 1..N across the whole path. */
  pathOrder: number;
  title: string;
  state: SectionState;
  crowns: number;
  /** Questions in the lesson (notes not counted). */
  questionCount: number;
}

export interface PathTreeTopic {
  id: string;
  position: number;
  title: string;
  checkpoint: { unlocked: boolean; passed: boolean };
  subtopics: Array<{ id: string; position: number; title: string; sections: PathTreeSection[] }>;
}

export type PathNext =
  { type: 'section'; id: string } | { type: 'checkpoint'; topicId: string } | null;

export interface PathTree {
  path: PathSummary;
  progress: { completedSections: number; totalSections: number; percent: number };
  /** The first thing left to do, in path order; null when the path is finished. */
  next: PathNext;
  topics: PathTreeTopic[];
}

// ─── deriving states ────────────────────────────────────────────────────────

export interface TreeStructure {
  topics: Array<{ id: string; position: number; title: string }>;
  subtopics: Array<{ id: string; topicId: string; position: number; title: string }>;
  sections: Array<{
    id: string;
    subtopicId: string;
    topicId: string;
    position: number;
    pathOrder: number;
    title: string;
    questionCount: number;
  }>;
}

export interface TreeProgress {
  sections: Array<{ sectionId: string; completed: boolean; crowns: number }>;
  topics: Array<{ topicId: string; checkpointPassed: boolean }>;
}

/**
 * Builds the tree. A section is unlocked when it has a progress row (rows are
 * created by the unlock rules) and completed when that row is completed. A
 * topic's checkpoint unlocks when all its sections are completed.
 */
export function derivePathTree(
  path: PathSummary,
  structure: TreeStructure,
  progress: TreeProgress,
): PathTree {
  const sectionProgress = new Map(progress.sections.map((p) => [p.sectionId, p]));
  const passed = new Set(progress.topics.filter((t) => t.checkpointPassed).map((t) => t.topicId));
  const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

  let completedSections = 0;
  const topics: PathTreeTopic[] = [...structure.topics].sort(byPosition).map((topic) => {
    const subtopics = structure.subtopics
      .filter((s) => s.topicId === topic.id)
      .sort(byPosition)
      .map((sub) => ({
        id: sub.id,
        position: sub.position,
        title: sub.title,
        sections: structure.sections
          .filter((x) => x.subtopicId === sub.id)
          .sort(byPosition)
          .map((x): PathTreeSection => {
            const p = sectionProgress.get(x.id);
            const state: SectionState = !p ? 'locked' : p.completed ? 'completed' : 'unlocked';
            if (state === 'completed') completedSections++;
            return {
              id: x.id,
              position: x.position,
              pathOrder: x.pathOrder,
              title: x.title,
              state,
              crowns: p?.crowns ?? 0,
              questionCount: x.questionCount,
            };
          }),
      }));
    const all = subtopics.flatMap((s) => s.sections);
    const unlocked = all.length > 0 && all.every((x) => x.state === 'completed');
    return {
      id: topic.id,
      position: topic.position,
      title: topic.title,
      checkpoint: { unlocked, passed: unlocked && passed.has(topic.id) },
      subtopics,
    };
  });

  // Next: walk the path in order; the first open lesson or open checkpoint.
  let next: PathNext = null;
  outer: for (const topic of topics) {
    for (const section of topic.subtopics.flatMap((s) => s.sections)) {
      if (section.state === 'unlocked') {
        next = { type: 'section', id: section.id };
        break outer;
      }
    }
    if (topic.checkpoint.unlocked && !topic.checkpoint.passed) {
      next = { type: 'checkpoint', topicId: topic.id };
      break;
    }
  }

  const totalSections = structure.sections.length;
  return {
    path,
    progress: {
      completedSections,
      totalSections,
      percent: totalSections === 0 ? 0 : Math.floor((completedSections * 100) / totalSections),
    },
    next,
    topics,
  };
}

// ─── requests ───────────────────────────────────────────────────────────────

export const updatePathRequestSchema = z
  .object({
    subject: z
      .string()
      .trim()
      .min(2, 'Enter at least 2 characters.')
      .max(FIELD_LIMITS.title, `Use ${FIELD_LIMITS.title} characters or fewer.`),
    status: z.enum(
      ['active', 'archived'] satisfies PathStatus[],
      'Status must be active or archived.',
    ),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to change.');
export type UpdatePathRequest = z.infer<typeof updatePathRequestSchema>;

export const setActivePathRequestSchema = z.object({ pathId: z.uuid('Not a valid path id.') });
export type SetActivePathRequest = z.infer<typeof setActivePathRequestSchema>;
