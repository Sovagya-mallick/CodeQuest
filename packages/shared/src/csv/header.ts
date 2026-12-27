// Step 3: find the header row and map column names (LLD section 5.2).

export const CANONICAL_COLUMNS = [
  'topic_no',
  'topic',
  'subtopic_no',
  'subtopic',
  'section_no',
  'section',
  'item_type',
  'question',
  'option_a',
  'option_b',
  'option_c',
  'option_d',
  'answer',
  'explanation',
  'difficulty',
] as const;
export type Column = (typeof CANONICAL_COLUMNS)[number];

export const REQUIRED_COLUMNS: readonly Column[] = [
  'topic_no',
  'topic',
  'subtopic_no',
  'subtopic',
  'section_no',
  'section',
  'item_type',
  'question',
  'answer',
];

const ALIASES: Record<string, Column> = {
  topic_number: 'topic_no',
  topic_num: 'topic_no',
  topic_id: 'topic_no',
  t_no: 'topic_no',
  topic_title: 'topic',
  topic_name: 'topic',
  sub_topic_no: 'subtopic_no',
  subtopic_number: 'subtopic_no',
  subtopic_num: 'subtopic_no',
  subtopic_id: 'subtopic_no',
  sub_topic: 'subtopic',
  subtopic_title: 'subtopic',
  subtopic_name: 'subtopic',
  section_number: 'section_no',
  section_num: 'section_no',
  lesson_no: 'section_no',
  section_id: 'section_no',
  lesson: 'section',
  section_title: 'section',
  section_name: 'section',
  type: 'item_type',
  question_type: 'item_type',
  prompt: 'question',
  front: 'question',
  title: 'question',
  correct_answer: 'answer',
  back: 'answer',
  a: 'option_a',
  b: 'option_b',
  c: 'option_c',
  d: 'option_d',
  choice_a: 'option_a',
  choice_b: 'option_b',
  choice_c: 'option_c',
  choice_d: 'option_d',
  option_1: 'option_a',
  option_2: 'option_b',
  option_3: 'option_c',
  option_4: 'option_d',
};

/** "Topic No." / "**topic-no**" → "topic_no" */
export function normalizeHeaderName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[*`"'.#]/g, '')
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

export function toCanonical(name: string): Column | null {
  const n = normalizeHeaderName(name);
  if ((CANONICAL_COLUMNS as readonly string[]).includes(n)) return n as Column;
  return ALIASES[n] ?? null;
}

/** A row is a header if at least this many cells are known column names. */
export const HEADER_MIN_MATCHES = 8;

export function isHeaderRow(cells: string[]): boolean {
  return cells.filter((c) => toCanonical(c) !== null).length >= HEADER_MIN_MATCHES;
}

export interface HeaderMap {
  /** Canonical column → cell index (first occurrence wins). */
  index: Partial<Record<Column, number>>;
  unknown: string[];
  missing: Column[];
}

export function mapHeader(cells: string[]): HeaderMap {
  const index: Partial<Record<Column, number>> = {};
  const unknown: string[] = [];
  cells.forEach((cell, i) => {
    const col = toCanonical(cell);
    if (col === null) {
      if (cell.trim() !== '') unknown.push(cell.trim());
    } else if (index[col] === undefined) {
      index[col] = i;
    }
  });
  const missing = REQUIRED_COLUMNS.filter((c) => index[c] === undefined);
  return { index, unknown, missing };
}
