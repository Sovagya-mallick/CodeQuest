// Steps 3–7 of the import pipeline (LLD section 5.2): header, normalize,
// validate, build the tree and summarize. Pure: no I/O, same result in the
// API and in tests.
import { FIELD_LIMITS, IMPORT_LIMITS, ITEM_TYPES, type ItemType } from '../constants.js';
import { type Column, isHeaderRow, mapHeader, type HeaderMap } from './header.js';
import { cleanText, detectDelimiter, parseCsv } from './parse.js';
import type {
  ImportIssue,
  ImportPreview,
  IssueCode,
  IssueLevel,
  ParsedItem,
  ParsedTree,
  ProcessResult,
} from './types.js';

const LETTERS = ['A', 'B', 'C', 'D'] as const;
const OPTION_COLUMNS = ['option_a', 'option_b', 'option_c', 'option_d'] as const;

// ─── value helpers ──────────────────────────────────────────────────────────

/** NFC, trim, single spaces; line breaks become spaces unless `keepLines`. */
export function cleanValue(value: string | undefined, keepLines = false): string {
  if (!value) return '';
  let v = value.normalize('NFC');
  v = keepLines
    ? v
        .split('\n')
        .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
    : v.replace(/\s+/g, ' ');
  return v.trim();
}

/** Lower-case, no punctuation, single spaces: used to compare names and questions. */
export function looseKey(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim();
}

/** The text an item's `match_key` hash is computed from (LLD section 5.6). */
export function matchKeySource(
  topic: string,
  subtopic: string,
  section: string,
  question: string,
): string {
  return [topic, subtopic, section, question].map(looseKey).join('|');
}

const TYPE_SYNONYMS: Record<string, ItemType> = {
  multiple_choice: 'mcq',
  mcq_single: 'mcq',
  multiplechoice: 'mcq',
  true_false: 'true_false',
  truefalse: 'true_false',
  tf: 'true_false',
  t_f: 'true_false',
  boolean: 'true_false',
  fill_in_the_blank: 'fill_blank',
  fill_in_the_blanks: 'fill_blank',
  fill_in_blank: 'fill_blank',
  fill_blanks: 'fill_blank',
  blank: 'fill_blank',
  card: 'flashcard',
  flash_card: 'flashcard',
  concept: 'note',
  theory: 'note',
  explanation: 'note',
};

export function normalizeItemType(value: string): ItemType | null {
  const v = value
    .trim()
    .toLowerCase()
    .replace(/[\s/-]+/g, '_')
    .replace(/_+/g, '_');
  if ((ITEM_TYPES as readonly string[]).includes(v)) return v as ItemType;
  return TYPE_SYNONYMS[v] ?? null;
}

function parseOrderNumber(value: string): number | null {
  const m = /^(\d{1,3})(?:\.0+)?$/.exec(value.trim());
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 999 ? n : null;
}

function normalizeTrueFalse(value: string): 'TRUE' | 'FALSE' | null {
  const v = value.trim().toLowerCase().replace(/[.!]$/, '');
  if (['true', 't', 'yes', 'y', '1'].includes(v)) return 'TRUE';
  if (['false', 'f', 'no', 'n', '0'].includes(v)) return 'FALSE';
  return null;
}

/** Original letter index (0–3) the answer points to, or null. */
function mcqAnswerIndex(answer: string, options: string[]): number | null {
  const v = answer.trim();
  const letter = /^(?:option\s*)?\(?([A-Da-d])\)?[).:]?$/i.exec(v);
  if (letter) return letter[1]!.toUpperCase().charCodeAt(0) - 65;
  const digit = /^\(?([1-4])\)?[).:]?$/.exec(v);
  if (digit) return Number(digit[1]) - 1;
  const byText = options.findIndex((o) => o !== '' && o.toLowerCase() === v.toLowerCase());
  return byText === -1 ? null : byText;
}

function parseDifficulty(value: string): 1 | 2 | 3 | null {
  const v = value.trim().toLowerCase();
  if (v === '') return 2;
  if (v === '1' || v === 'easy') return 1;
  if (v === '2' || v === 'medium') return 2;
  if (v === '3' || v === 'hard') return 3;
  return null;
}

const cut = (v: string) => (v.length > 80 ? `${v.slice(0, 77)}…` : v);

// ─── main ───────────────────────────────────────────────────────────────────

interface RowData {
  row: number;
  /** The row passed every per-row check, so `item` can go into the tree. */
  ok: boolean;
  /** item_type is not "note" (or not recognized): the row was meant as a question. */
  isQuestion: boolean;
  topicNo: number;
  topic: string;
  subtopicNo: number;
  subtopic: string;
  sectionNo: number;
  section: string;
  item: ParsedItem | null;
}

export interface ProcessOptions {
  minutesPerDay: number;
}

export function processCsv(raw: string, options: ProcessOptions): ProcessResult {
  const issues: ImportIssue[] = [];
  const add = (
    level: IssueLevel,
    code: IssueCode,
    message: string,
    extra: { row?: number; column?: Column | string; value?: string } = {},
  ) => {
    issues.push({
      level,
      code,
      message,
      ...(extra.row !== undefined ? { row: extra.row } : {}),
      ...(extra.column !== undefined ? { column: extra.column } : {}),
      ...(extra.value !== undefined && extra.value !== '' ? { value: cut(extra.value) } : {}),
    });
  };
  const fail = (rowCount: number): ProcessResult => finish(issues, rowCount, null, options);

  const text = cleanText(raw);
  const records = parseCsv(text, detectDelimiter(text));

  // Step 3: header. Text before it (an AI's "Here is your CSV:") is ignored.
  const headerAt = records.findIndex((r) => isHeaderRow(r.cells));
  if (headerAt === -1) {
    if (records.length === 0) {
      add('error', 'EMPTY_FILE', 'The file is empty.');
    } else {
      add(
        'error',
        'HEADER_NOT_FOUND',
        'Could not find the header line. The first line of the CSV must be: topic_no,topic,subtopic_no,subtopic,section_no,section,item_type,question,option_a,option_b,option_c,option_d,answer,explanation,difficulty',
      );
    }
    return fail(0);
  }
  const header: HeaderMap = mapHeader(records[headerAt]!.cells);
  for (const col of header.missing) {
    add('error', 'HEADER_MISSING_COLUMN', `The header has no "${col}" column.`, {
      row: 1,
      column: col,
    });
  }
  for (const name of header.unknown) {
    add('warning', 'HEADER_UNKNOWN_COLUMN', `Column "${name}" is not used and was ignored.`, {
      row: 1,
      value: name,
    });
  }
  if (header.missing.length > 0) return fail(0);

  // Rows are numbered like a spreadsheet: header = 1. Repeated headers (from
  // "continue" parts) are skipped but still count as rows.
  const dataRows: Array<{ row: number; cells: string[] }> = [];
  records.slice(headerAt + 1).forEach((r, i) => {
    const row = i + 2;
    if (isHeaderRow(r.cells)) return;
    // Prose between or after CSV parts ("Here is the next part:") is one cell.
    if (r.cells.length === 1) {
      add('warning', 'TEXT_LINE_IGNORED', 'A line of text that is not a CSV row was ignored.', {
        row,
        value: r.cells[0]!.trim(),
      });
      return;
    }
    dataRows.push({ row, cells: r.cells });
  });
  if (dataRows.length === 0) {
    add('error', 'EMPTY_FILE', 'The file has a header but no rows under it.');
    return fail(0);
  }
  if (dataRows.length > IMPORT_LIMITS.maxRows) {
    add(
      'error',
      'TOO_MANY_ROWS',
      `The file has ${dataRows.length} rows; the limit is ${IMPORT_LIMITS.maxRows}. Ask the AI for fewer topics.`,
    );
    return fail(dataRows.length);
  }

  // Step 4 + per-row part of step 5.
  const headerWidth = records[headerAt]!.cells.length;
  const structured: RowData[] = [];
  for (const { row, cells } of dataRows) {
    const get = (col: Column, keepLines = false) => {
      const i = header.index[col];
      return i === undefined ? '' : cleanValue(cells[i], keepLines);
    };
    let ok = true;
    const err = (code: IssueCode, message: string, column?: Column, value?: string) => {
      add('error', code, message, { row, column, value });
      ok = false;
    };
    const warn = (code: IssueCode, message: string, column?: Column, value?: string) =>
      add('warning', code, message, { row, column, value });

    if (cells.length > headerWidth && cells.slice(headerWidth).some((c) => c.trim() !== '')) {
      warn(
        'EXTRA_CELLS',
        `Row has ${cells.length} cells but the header has ${headerWidth}. A value with a comma probably needs double quotes.`,
      );
    }

    const typeRaw = get('item_type');
    const type = typeRaw ? normalizeItemType(typeRaw) : null;
    const required: Column[] = [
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
    for (const col of required) {
      if (get(col) === '') err('REQUIRED_EMPTY', `"${col}" is empty.`, col);
    }
    if (typeRaw && !type) {
      err(
        'INVALID_TYPE',
        `"item_type" is "${cut(typeRaw)}"; use note, mcq, true_false, fill_blank or flashcard.`,
        'item_type',
        typeRaw,
      );
    }

    const numbers = (['topic_no', 'subtopic_no', 'section_no'] as const).map((col) => {
      const v = get(col);
      if (v === '') return 0;
      const n = parseOrderNumber(v);
      if (n === null)
        err('INVALID_NUMBER', `"${col}" must be a whole number from 1 to 999.`, col, v);
      return n ?? 0;
    });

    const topic = get('topic');
    const subtopic = get('subtopic');
    const section = get('section');
    const question = get('question');
    const isNote = type === 'note';
    const answerRaw = get('answer', isNote);
    const explanation = get('explanation');

    const tooLong = (col: Column, value: string, max: number) => {
      if (value.length > max) {
        err('TOO_LONG', `"${col}" is ${value.length} characters; the limit is ${max}.`, col);
      }
    };
    tooLong('topic', topic, FIELD_LIMITS.title);
    tooLong('subtopic', subtopic, FIELD_LIMITS.title);
    tooLong('section', section, FIELD_LIMITS.title);
    tooLong('question', question, FIELD_LIMITS.question);
    tooLong('answer', answerRaw, isNote ? FIELD_LIMITS.noteBody : FIELD_LIMITS.answer);
    tooLong('explanation', explanation, FIELD_LIMITS.explanation);

    const rawOptions = OPTION_COLUMNS.map((c) => get(c));
    let options: string[] | null = null;
    let answer = answerRaw;

    if (type === 'mcq') {
      rawOptions.forEach((o, i) => tooLong(OPTION_COLUMNS[i]!, o, FIELD_LIMITS.option));
      const filled = rawOptions
        .map((text, index) => ({ text, index }))
        .filter((o) => o.text !== '');
      if (filled.length < 2) {
        err('MCQ_TOO_FEW_OPTIONS', 'An mcq needs at least 2 options (option_a to option_d).');
      } else if (answerRaw !== '') {
        const index = mcqAnswerIndex(answerRaw, rawOptions);
        const position = filled.findIndex((o) => o.index === index);
        if (index === null || position === -1) {
          err(
            'MCQ_ANSWER_INVALID',
            `"answer" is "${cut(answerRaw)}", but for mcq it must be the letter of a filled option (${filled.map((o) => LETTERS[o.index]).join(', ')}).`,
            'answer',
            answerRaw,
          );
        } else {
          options = filled.map((o) => o.text);
          answer = LETTERS[position]!;
          const seen = new Set<string>();
          if (
            options.some((o) =>
              seen.has(o.toLowerCase()) ? true : (seen.add(o.toLowerCase()), false),
            )
          ) {
            warn('MCQ_DUPLICATE_OPTIONS', 'Two options have the same text.');
          }
        }
      }
    } else if (type !== null && rawOptions.some((o) => o !== '')) {
      warn('OPTIONS_IGNORED', `Options are only used for mcq, so they were ignored for ${type}.`);
    }

    if (type === 'true_false' && answerRaw !== '') {
      const tf = normalizeTrueFalse(answerRaw);
      if (tf === null) {
        err(
          'TF_ANSWER_INVALID',
          `"answer" is "${cut(answerRaw)}", but for true_false it must be TRUE or FALSE.`,
          'answer',
          answerRaw,
        );
      } else {
        answer = tf;
      }
    }
    if (type === 'fill_blank' && question !== '' && !/_{2,}/.test(question)) {
      warn(
        'FILL_BLANK_NO_GAP',
        'The question has no ___ for the missing word; the answer box will show under it.',
        'question',
      );
    }

    const difficultyRaw = get('difficulty');
    let difficulty = parseDifficulty(difficultyRaw);
    if (difficulty === null) {
      warn(
        'DIFFICULTY_INVALID',
        `"difficulty" is "${cut(difficultyRaw)}"; using 2 (medium).`,
        'difficulty',
        difficultyRaw,
      );
      difficulty = 2;
    }

    // Rows with usable numbers and names take part in the structure checks even
    // if they have other errors, so every problem is reported in one pass.
    if (numbers.every((n) => n > 0) && topic && subtopic && section) {
      structured.push({
        row,
        ok: ok && type !== null,
        isQuestion: type !== 'note',
        topicNo: numbers[0]!,
        topic,
        subtopicNo: numbers[1]!,
        subtopic,
        sectionNo: numbers[2]!,
        section,
        item:
          ok && type
            ? {
                type,
                question,
                options,
                answer,
                explanation: isNote || explanation === '' ? null : explanation,
                difficulty,
                sourceRow: row,
              }
            : null,
      });
    }
  }

  // Step 5, across rows: one name per number, sections with questions, etc.
  const consistent = checkConsistency(structured, add);
  const tree = buildTree(consistent, add);

  const errorCount = issues.filter((i) => i.level === 'error').length;
  return finish(issues, dataRows.length, errorCount === 0 ? tree : null, options);
}

type AddIssue = (
  level: IssueLevel,
  code: IssueCode,
  message: string,
  extra?: { row?: number; column?: Column | string; value?: string },
) => void;

function checkConsistency(rows: RowData[], add: AddIssue): RowData[] {
  const names = new Map<string, { name: string; row: number }>();
  const out: RowData[] = [];
  for (const r of rows) {
    const keys: Array<[string, string, Column, string]> = [
      [`t${r.topicNo}`, r.topic, 'topic', `topic_no ${r.topicNo}`],
      [
        `t${r.topicNo}/s${r.subtopicNo}`,
        r.subtopic,
        'subtopic',
        `subtopic_no ${r.subtopicNo} in topic ${r.topicNo}`,
      ],
      [
        `t${r.topicNo}/s${r.subtopicNo}/x${r.sectionNo}`,
        r.section,
        'section',
        `section_no ${r.sectionNo} in topic ${r.topicNo}, subtopic ${r.subtopicNo}`,
      ],
    ];
    let ok = true;
    for (const [key, name, column, label] of keys) {
      const first = names.get(key);
      if (!first) {
        names.set(key, { name, row: r.row });
      } else if (looseKey(first.name) !== looseKey(name)) {
        add(
          'error',
          'NAME_MISMATCH',
          `${label} is named "${cut(name)}" here but "${cut(first.name)}" on row ${first.row}. Use one name.`,
          { row: r.row, column, value: name },
        );
        ok = false;
      }
    }
    if (ok) out.push(r);
  }

  // The same name under two different numbers is suspicious but allowed.
  const topicByName = new Map<string, number>();
  for (const r of out) {
    const k = looseKey(r.topic);
    const n = topicByName.get(k);
    if (n === undefined) topicByName.set(k, r.topicNo);
    else if (n !== r.topicNo) {
      add(
        'warning',
        'DUPLICATE_NAME',
        `Topics ${n} and ${r.topicNo} are both named "${cut(r.topic)}".`,
        {
          row: r.row,
          column: 'topic',
        },
      );
      topicByName.set(k, r.topicNo); // report once per pair
    }
  }
  return out;
}

function buildTree(rows: RowData[], add: AddIssue): ParsedTree {
  type SectionAcc = {
    no: number;
    title: string;
    firstRow: number;
    items: ParsedItem[];
    seen: Set<string>;
    /** Any row meant as a question, valid or not. */
    hasQuestionRow: boolean;
  };
  type SubAcc = { no: number; title: string; sections: Map<number, SectionAcc> };
  type TopicAcc = { no: number; title: string; subtopics: Map<number, SubAcc> };
  const topics = new Map<number, TopicAcc>();

  for (const r of rows) {
    let t = topics.get(r.topicNo);
    if (!t) topics.set(r.topicNo, (t = { no: r.topicNo, title: r.topic, subtopics: new Map() }));
    let s = t.subtopics.get(r.subtopicNo);
    if (!s)
      t.subtopics.set(
        r.subtopicNo,
        (s = { no: r.subtopicNo, title: r.subtopic, sections: new Map() }),
      );
    let x = s.sections.get(r.sectionNo);
    if (!x) {
      s.sections.set(
        r.sectionNo,
        (x = {
          no: r.sectionNo,
          title: r.section,
          firstRow: r.row,
          items: [],
          seen: new Set(),
          hasQuestionRow: false,
        }),
      );
    }
    if (r.isQuestion) x.hasQuestionRow = true;
    if (!r.ok || !r.item) continue;
    const key = `${r.item.type === 'note' ? 'n' : 'q'}:${looseKey(r.item.question)}`;
    if (x.seen.has(key)) {
      add(
        'warning',
        'DUPLICATE_ITEM',
        'The same question appears earlier in this section; this copy was skipped.',
        {
          row: r.row,
          column: 'question',
          value: r.item.question,
        },
      );
      continue;
    }
    x.seen.add(key);
    x.items.push(r.item);
  }

  const sorted = <T extends { no: number }>(m: Map<number, T>) =>
    [...m.values()].sort((a, b) => a.no - b.no);
  const gap = (nos: number[], what: string) => {
    if (nos.some((n, i) => n !== i + 1)) {
      add(
        'warning',
        'NUMBER_GAP',
        `${what} are numbered ${nos.join(', ')}; they were renumbered in order.`,
      );
    }
  };

  const tree: ParsedTree = { topics: [] };
  const topicList = sorted(topics);
  gap(
    topicList.map((t) => t.no),
    'Topics',
  );
  for (const t of topicList) {
    const subs = sorted(t.subtopics);
    gap(
      subs.map((s) => s.no),
      `Subtopics of topic ${t.no}`,
    );
    tree.topics.push({
      title: t.title,
      subtopics: subs.map((s) => {
        const sections = sorted(s.sections);
        gap(
          sections.map((x) => x.no),
          `Sections of topic ${t.no}, subtopic ${s.no}`,
        );
        return {
          title: s.title,
          sections: sections.map((x) => {
            const questions = x.items.filter((i) => i.type !== 'note').length;
            const label = `Section "${cut(x.title)}" (topic ${t.no}, subtopic ${s.no}, section ${x.no})`;
            if (!x.hasQuestionRow) {
              add('error', 'SECTION_NO_QUESTIONS', `${label} has no questions, only notes.`, {
                row: x.firstRow,
              });
            } else if (questions > 0 && questions === x.items.length) {
              add(
                'warning',
                'SECTION_NO_NOTE',
                `${label} has no note; the lesson starts with questions.`,
                {
                  row: x.firstRow,
                },
              );
            }
            return { title: x.title, items: x.items };
          }),
        };
      }),
    });
  }
  return tree;
}

// ─── step 7: summarize ──────────────────────────────────────────────────────

function finish(
  issues: ImportIssue[],
  rowCount: number,
  tree: ParsedTree | null,
  options: ProcessOptions,
): ProcessResult {
  issues.sort(
    (a, b) =>
      (a.row ?? 0) - (b.row ?? 0) || (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1),
  );
  const errorCount = issues.filter((i) => i.level === 'error').length;
  const valid = errorCount === 0 && tree !== null;
  return {
    valid,
    rowCount,
    issues,
    errorCount,
    warningCount: issues.length - errorCount,
    tree: valid ? tree : null,
    preview: valid ? buildPreview(tree, options) : null,
  };
}

export function countTree(tree: ParsedTree) {
  const byType = Object.fromEntries(ITEM_TYPES.map((t) => [t, 0])) as Record<ItemType, number>;
  let subtopics = 0;
  let sections = 0;
  for (const t of tree.topics) {
    subtopics += t.subtopics.length;
    for (const s of t.subtopics) {
      sections += s.sections.length;
      for (const x of s.sections) for (const i of x.items) byType[i.type]++;
    }
  }
  const notes = byType.note;
  const questions = Object.values(byType).reduce((a, b) => a + b, 0) - notes;
  return { topics: tree.topics.length, subtopics, sections, notes, questions, byType };
}

export function buildPreview(tree: ParsedTree, options: ProcessOptions): ImportPreview {
  const counts = countTree(tree);
  const sectionsPerDay = Math.max(1, Math.round(options.minutesPerDay / 5));
  const allQuestions = tree.topics.flatMap((t) =>
    t.subtopics.flatMap((s) => s.sections.flatMap((x) => x.items.filter((i) => i.type !== 'note'))),
  );
  // Evenly spread, so the sample covers basic to advanced (and is the same every time).
  const sampleSize = Math.min(5, allQuestions.length);
  const sample = Array.from({ length: sampleSize }, (_, k) => {
    const item = allQuestions[Math.floor((k * allQuestions.length) / sampleSize)]!;
    return { type: item.type, question: item.question, options: item.options, answer: item.answer };
  });
  return {
    counts,
    estimatedDays: Math.ceil(counts.sections / sectionsPerDay),
    topics: tree.topics.map((t, ti) => ({
      no: ti + 1,
      title: t.title,
      subtopics: t.subtopics.map((s, si) => ({
        no: si + 1,
        title: s.title,
        sections: s.sections.map((x, xi) => ({
          no: xi + 1,
          title: x.title,
          items: x.items.length,
        })),
      })),
    })),
    sample,
  };
}
