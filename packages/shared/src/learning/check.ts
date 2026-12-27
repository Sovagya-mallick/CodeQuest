// Answer checking (LLD section 6.3). Pure, so the API grades with it and the
// tests pin the rules down.
import type { ItemType } from '../constants.js';

export type AnswerResultKind = 'correct' | 'almost' | 'wrong' | 'knew' | 'didnt_know' | 'seen';
export type SelfRating = 'knew' | 'didnt_know';

export interface GradableItem {
  type: ItemType;
  /** mcq: 'A'..'D'; true_false: 'TRUE'/'FALSE'; fill_blank: alternatives split by '|'; flashcard: the back. */
  answer: string;
}

/**
 * NFKC → lower-case → punctuation becomes a space, except `+` and `#` (C++, C#)
 * and a `.` between two letters or digits (Node.js, 3.14) → single spaces → trim.
 */
export function normAnswer(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s+#.]/gu, ' ')
    .replace(/(?<![\p{L}\p{N}])\.|\.(?![\p{L}\p{N}])/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Edit distance (insert, delete, substitute), two rows of memory. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = cur;
  }
  return prev[b.length]!;
}

const isNumeric = (s: string) => /^[+-]?\d+([.,]\d+)?$/.test(s);
/** Typos allowed for an accepted answer of this length; numbers must be exact. */
const tolerance = (a: string) => (isNumeric(a) ? 0 : a.length <= 4 ? 0 : a.length <= 8 ? 1 : 2);

/** The accepted alternatives of a fill_blank answer, normalized. */
export const acceptedAnswers = (answer: string) =>
  answer.split('|').map(normAnswer).filter(Boolean);

export function checkAnswer(
  item: GradableItem,
  given: string | null | undefined,
  selfRating?: SelfRating | null,
): AnswerResultKind {
  switch (item.type) {
    case 'note':
      return 'seen';
    case 'mcq':
      return (given ?? '').trim().toUpperCase() === item.answer ? 'correct' : 'wrong';
    case 'true_false':
      return (given ?? '').trim().toUpperCase() === item.answer ? 'correct' : 'wrong';
    case 'flashcard':
      return selfRating === 'knew' ? 'knew' : 'didnt_know';
    case 'fill_blank': {
      const g = normAnswer(given ?? '');
      if (!g) return 'wrong';
      const accepted = acceptedAnswers(item.answer);
      if (accepted.includes(g)) return 'correct';
      return accepted.some((a) => levenshtein(g, a) <= tolerance(a)) ? 'almost' : 'wrong';
    }
    default:
      return 'wrong';
  }
}

/** Counts towards the score: almost and flashcard "knew" count as correct. */
export const isCorrectResult = (r: AnswerResultKind) =>
  r === 'correct' || r === 'almost' || r === 'knew';
