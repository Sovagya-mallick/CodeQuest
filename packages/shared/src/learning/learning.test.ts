import { describe, expect, it } from 'vitest';
import { checkAnswer, levenshtein, normAnswer } from './check.js';
import { planCheckpoint, planLesson, scorePercent, SESSION_LIMITS } from './plan.js';
import { lessonOutcome } from './progress.js';

describe('normAnswer', () => {
  it('keeps C++, C#, Node.js and decimals; drops other punctuation', () => {
    expect(normAnswer('  C++ ')).toBe('c++');
    expect(normAnswer('C#')).toBe('c#');
    expect(normAnswer('Node.js')).toBe('node.js');
    expect(normAnswer('3.14')).toBe('3.14');
    expect(normAnswer('The end.')).toBe('the end');
    expect(normAnswer('O(n)')).toBe('o n');
    expect(normAnswer('Ｆｕｌｌ　width')).toBe('full width');
  });
});

describe('levenshtein', () => {
  it('counts edits', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('same', 'same')).toBe(0);
  });
});

describe('checkAnswer', () => {
  it('grades mcq and true_false exactly (case-insensitive letters)', () => {
    expect(checkAnswer({ type: 'mcq', answer: 'B' }, 'b')).toBe('correct');
    expect(checkAnswer({ type: 'mcq', answer: 'B' }, 'C')).toBe('wrong');
    expect(checkAnswer({ type: 'true_false', answer: 'FALSE' }, 'false')).toBe('correct');
    expect(checkAnswer({ type: 'true_false', answer: 'FALSE' }, null)).toBe('wrong');
  });

  it('accepts any alternative of fill_blank, with typo tolerance by length', () => {
    const item = { type: 'fill_blank' as const, answer: 'O(n)|linear' };
    expect(checkAnswer(item, 'o(n)')).toBe('correct');
    expect(checkAnswer(item, 'Linear')).toBe('correct');
    expect(checkAnswer(item, 'lineer')).toBe('almost'); // 6 letters: 1 typo allowed
    expect(checkAnswer(item, 'linaer')).toBe('wrong'); // a swap is 2 edits
    expect(checkAnswer({ type: 'fill_blank', answer: 'binary search' }, 'binery serch')).toBe(
      'almost',
    );
    expect(checkAnswer({ type: 'fill_blank', answer: 'heap' }, 'heep')).toBe('wrong'); // ≤ 4: exact
    expect(checkAnswer({ type: 'fill_blank', answer: 'tree' }, '')).toBe('wrong');
  });

  it('never tolerates typos in numbers', () => {
    expect(checkAnswer({ type: 'fill_blank', answer: '1024' }, '1024')).toBe('correct');
    expect(checkAnswer({ type: 'fill_blank', answer: '10245' }, '10246')).toBe('wrong');
  });

  it('uses the self-rating for flashcards and "seen" for notes', () => {
    expect(checkAnswer({ type: 'flashcard', answer: 'x' }, null, 'knew')).toBe('knew');
    expect(checkAnswer({ type: 'flashcard', answer: 'x' }, null, 'didnt_know')).toBe('didnt_know');
    expect(checkAnswer({ type: 'note', answer: 'body' }, null)).toBe('seen');
  });
});

describe('planLesson', () => {
  const notes = [{ id: 'n1' }, { id: 'n2' }];
  const questions = Array.from({ length: 5 }, (_, i) => ({ id: `q${i}`, correctCount: 0 }));

  it('puts notes first, then every question, shuffled the same way for the same seed', () => {
    const a = planLesson({ notes, questions, isReplay: false, seed: 's1' });
    expect(a.slice(0, 2)).toEqual([
      { itemId: 'n1', mode: 'learn' },
      { itemId: 'n2', mode: 'learn' },
    ]);
    expect(
      a
        .slice(2)
        .map((s) => s.itemId)
        .sort(),
    ).toEqual(['q0', 'q1', 'q2', 'q3', 'q4']);
    expect(planLesson({ notes, questions, isReplay: false, seed: 's1' })).toEqual(a);
  });

  it('puts notes last on a replay', () => {
    const plan = planLesson({ notes, questions, isReplay: true, seed: 's' });
    expect(plan.slice(-2).map((s) => s.mode)).toEqual(['learn', 'learn']);
  });

  it('caps questions, preferring those answered correctly least often', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({
      id: `q${i}`,
      correctCount: i < 12 ? 0 : 5,
    }));
    const plan = planLesson({ notes: [], questions: many, isReplay: false, seed: 'x' });
    expect(plan).toHaveLength(SESSION_LIMITS.lessonQuestions);
    expect(plan.every((s) => Number(s.itemId.slice(1)) < 12)).toBe(true);
    expect(planLesson({ notes: [], questions: many, isReplay: true, seed: 'x' })).toHaveLength(10);
  });
});

describe('planCheckpoint', () => {
  it('spreads 15 questions across subtopics, harder ones first', () => {
    const questions = [
      ...Array.from({ length: 20 }, (_, i) => ({
        id: `a${i}`,
        subtopicPosition: 1,
        difficulty: i < 8 ? 3 : 1,
      })),
      ...Array.from({ length: 3 }, (_, i) => ({ id: `b${i}`, subtopicPosition: 2, difficulty: 2 })),
    ];
    const plan = planCheckpoint({ questions, seed: 'cp' });
    expect(plan).toHaveLength(15);
    const ids = plan.map((s) => s.itemId);
    expect(ids.filter((id) => id.startsWith('b'))).toHaveLength(3);
    // all 8 hard questions of subtopic 1 come before any easy one
    const fromA = ids.filter((id) => id.startsWith('a'));
    expect(fromA.filter((id) => Number(id.slice(1)) < 8)).toHaveLength(8);
    expect(new Set(ids).size).toBe(15);
  });

  it('uses every question when the topic has fewer than 15', () => {
    const questions = [{ id: 'x', subtopicPosition: 1, difficulty: 2 }];
    expect(planCheckpoint({ questions, seed: 's' })).toEqual([{ itemId: 'x', mode: 'question' }]);
  });
});

describe('scorePercent', () => {
  it('rounds', () => {
    expect(scorePercent(2, 3)).toBe(67);
    expect(scorePercent(7, 10)).toBe(70);
  });
});

describe('lessonOutcome', () => {
  const fresh = { completed: false, crowns: 0, lastCrownOn: null };
  it('fails below 70% and changes nothing', () => {
    expect(lessonOutcome(fresh, 69, '2026-12-27')).toMatchObject({
      passed: false,
      crowns: 0,
      crownGained: false,
    });
  });
  it('gives the first crown on completion', () => {
    expect(lessonOutcome(fresh, 70, '2026-12-27')).toEqual({
      passed: true,
      firstCompletion: true,
      crowns: 1,
      crownGained: true,
      lastCrownOn: '2026-12-27',
    });
  });
  it('gives crowns 2 and 3 for ≥ 90% replays on different days only', () => {
    const one = { completed: true, crowns: 1, lastCrownOn: '2026-12-27' };
    expect(lessonOutcome(one, 100, '2026-12-27').crownGained).toBe(false);
    expect(lessonOutcome(one, 89, '2026-12-28').crownGained).toBe(false);
    expect(lessonOutcome(one, 90, '2026-12-28')).toMatchObject({
      crowns: 2,
      crownGained: true,
      firstCompletion: false,
    });
    const three = { completed: true, crowns: 3, lastCrownOn: '2026-12-01' };
    expect(lessonOutcome(three, 100, '2026-12-28')).toMatchObject({
      crowns: 3,
      crownGained: false,
    });
  });
});
