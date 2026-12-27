import { describe, expect, it } from 'vitest';
import { derivePathTree, type TreeStructure, updatePathRequestSchema } from './path-tree.js';
import type { PathSummary } from './paths.js';

const path = { id: 'p', subject: 'S', status: 'active' } as PathSummary;

// Topic A: subtopic A1 (sections 1, 2); topic B: subtopic B1 (section 3).
const structure: TreeStructure = {
  topics: [
    { id: 'B', position: 2, title: 'Topic B' },
    { id: 'A', position: 1, title: 'Topic A' },
  ],
  subtopics: [
    { id: 'A1', topicId: 'A', position: 1, title: 'A1' },
    { id: 'B1', topicId: 'B', position: 1, title: 'B1' },
  ],
  sections: [
    {
      id: 's2',
      subtopicId: 'A1',
      topicId: 'A',
      position: 2,
      pathOrder: 2,
      title: 'two',
      questionCount: 4,
    },
    {
      id: 's1',
      subtopicId: 'A1',
      topicId: 'A',
      position: 1,
      pathOrder: 1,
      title: 'one',
      questionCount: 5,
    },
    {
      id: 's3',
      subtopicId: 'B1',
      topicId: 'B',
      position: 1,
      pathOrder: 3,
      title: 'three',
      questionCount: 6,
    },
  ],
};

const states = (tree: ReturnType<typeof derivePathTree>) =>
  tree.topics.flatMap((t) =>
    t.subtopics.flatMap((s) => s.sections.map((x) => `${x.id}:${x.state}`)),
  );

describe('derivePathTree', () => {
  it('starts with only the first lesson unlocked, sorted by position', () => {
    const tree = derivePathTree(path, structure, {
      sections: [{ sectionId: 's1', completed: false, crowns: 0 }],
      topics: [],
    });
    expect(tree.topics.map((t) => t.id)).toEqual(['A', 'B']);
    expect(states(tree)).toEqual(['s1:unlocked', 's2:locked', 's3:locked']);
    expect(tree.next).toEqual({ type: 'section', id: 's1' });
    expect(tree.progress).toEqual({ completedSections: 0, totalSections: 3, percent: 0 });
  });

  it('opens the checkpoint when a topic is done, then moves on after it is passed', () => {
    const done = [
      { sectionId: 's1', completed: true, crowns: 2 },
      { sectionId: 's2', completed: true, crowns: 1 },
    ];
    const before = derivePathTree(path, structure, { sections: done, topics: [] });
    expect(before.topics[0]!.checkpoint).toEqual({ unlocked: true, passed: false });
    expect(before.next).toEqual({ type: 'checkpoint', topicId: 'A' });
    expect(before.progress.percent).toBe(66);
    expect(before.topics[0]!.subtopics[0]!.sections[0]!.crowns).toBe(2);

    const after = derivePathTree(path, structure, {
      sections: [...done, { sectionId: 's3', completed: false, crowns: 0 }],
      topics: [{ topicId: 'A', checkpointPassed: true }],
    });
    expect(after.topics[0]!.checkpoint.passed).toBe(true);
    expect(after.next).toEqual({ type: 'section', id: 's3' });
  });

  it('has nothing next when everything is done', () => {
    const tree = derivePathTree(path, structure, {
      sections: ['s1', 's2', 's3'].map((id) => ({ sectionId: id, completed: true, crowns: 1 })),
      topics: ['A', 'B'].map((id) => ({ topicId: id, checkpointPassed: true })),
    });
    expect(tree.next).toBeNull();
    expect(tree.progress.percent).toBe(100);
  });
});

describe('updatePathRequestSchema', () => {
  it('accepts archive/restore and renames, rejects the rest', () => {
    expect(updatePathRequestSchema.safeParse({ status: 'archived' }).success).toBe(true);
    expect(updatePathRequestSchema.safeParse({ subject: ' New name ' }).success).toBe(true);
    expect(updatePathRequestSchema.safeParse({ status: 'draft' }).success).toBe(false);
    expect(updatePathRequestSchema.safeParse({}).success).toBe(false);
    expect(updatePathRequestSchema.safeParse({ ownerId: 'x' }).success).toBe(false);
  });
});
