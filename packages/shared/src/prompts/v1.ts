// Prompt template v1 (LLD section 4.3). Never edit a released version: copy it
// to v2.ts and change CURRENT_PROMPT_VERSION, so import error rates can be
// compared per version.
import { FIELD_LIMITS, GOAL_LABELS, type Goal, type Level } from '../constants.js';
import type { SizeTargets } from './size.js';

export const CSV_HEADER =
  'topic_no,topic,subtopic_no,subtopic,section_no,section,item_type,question,option_a,option_b,option_c,option_d,answer,explanation,difficulty';

/** From HLD section 4. Labelled as an example so the AI doesn't copy the content. */
const EXAMPLE_ROWS = [
  '1,Arrays,1,Basics,1,What is an array,note,Arrays in one line,,,,,"An array stores elements in contiguous memory, so index access is O(1).",,1',
  '1,Arrays,1,Basics,1,What is an array,mcq,Time to access arr[i]?,O(1),O(log n),O(n),O(n^2),A,Address is computed directly from the index.,1',
  '1,Arrays,1,Basics,1,What is an array,true_false,Inserting at the start of an array is O(1).,,,,,FALSE,All elements must shift right.,1',
].join('\n');

export interface PromptInput {
  subject: string;
  goal: Goal;
  level: Level;
  minutesPerDay: number;
  /** "YYYY-MM-DD" */
  targetDate?: string | null;
  notes?: string | null;
  size: SizeTargets;
}

/** Learner-typed text: one line, trimmed, length-limited. */
export function cleanInline(value: string, maxLength: number): string {
  return value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function buildPromptV1(input: PromptInput): string {
  const subject = cleanInline(input.subject, FIELD_LIMITS.title);
  const notes = input.notes ? cleanInline(input.notes, FIELD_LIMITS.pathNotes) : '';
  const {
    topics,
    subtopicsPerTopic: sub,
    sectionsPerSubtopic: sec,
    itemsPerSection: items,
  } = input.size;
  const until = input.targetDate ? `, until ${input.targetDate}` : '';

  return `You are an expert teacher. Create a complete learning roadmap for the subject below,
as a CSV file I can import into a learning app.

SUBJECT: ${subject}
GOAL: ${GOAL_LABELS[input.goal]}
MY CURRENT LEVEL: ${input.level}
TIME AVAILABLE: ${input.minutesPerDay} minutes per day${until}
${notes ? `EXTRA FOCUS: ${notes}\n` : ''}
STRUCTURE
- ${topics[0]} to ${topics[1]} topics, ordered from basic to advanced.
- Each topic has ${sub[0]} to ${sub[1]} subtopics.
- Each subtopic has ${sec[0]} to ${sec[1]} sections. A section is one 5-minute lesson.
- Each section has ${items[0]} to ${items[1]} rows:
  - The FIRST row of every section is a "note": a short, clear explanation of the key idea (max 120 words).
  - The other rows are questions on that section, mixing these types:
    mcq, true_false, fill_blank, flashcard.
  - Focus on the most important and most frequently asked questions for my goal.

COLUMNS (use exactly this header, in this order):
${CSV_HEADER}

RULES FOR EACH COLUMN
- topic_no, subtopic_no, section_no: whole numbers starting at 1. Repeat the same number and the same name on every row of that topic/subtopic/section.
- item_type: one of note, mcq, true_false, fill_blank, flashcard.
- question: for note, a short title; for fill_blank, a sentence with ___ where the answer goes.
- option_a to option_d: only for mcq (4 options, one correct). Leave empty for other types.
- answer:
  - mcq: only the letter A, B, C or D
  - true_false: TRUE or FALSE
  - fill_blank: the missing word(s); if several answers are acceptable, separate them with |
  - flashcard: the answer (max 30 words)
  - note: the explanation text
- explanation: one or two sentences explaining why the answer is correct (empty for notes).
- difficulty: 1 (easy), 2 (medium) or 3 (hard).

FORMAT
- Output ONLY the CSV. No introduction, no comments, no markdown, no code fences.
- Put double quotes around any value that contains a comma, a double quote or a line break.
  Inside a quoted value, write a double quote as two double quotes ("").
- Double-check every answer for correctness before writing it.

EXAMPLE ROWS (they only show the format; do not copy their content)
${EXAMPLE_ROWS}

If the output is too long for one message, stop at the end of a complete section and
wait for me to say "continue"; then continue with the next row, without repeating the header.
`;
}
