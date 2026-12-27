import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildFixPrompt } from './fix-prompt.js';
import { parseCsv } from './parse.js';
import { matchKeySource, processCsv } from './process.js';

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const opts = { minutesPerDay: 10 };
const codes = (r: ReturnType<typeof processCsv>, level?: 'error' | 'warning') =>
  r.issues.filter((i) => !level || i.level === level).map((i) => i.code);
const HEADER =
  'topic_no,topic,subtopic_no,subtopic,section_no,section,item_type,question,option_a,option_b,option_c,option_d,answer,explanation,difficulty';

describe('parseCsv', () => {
  it('handles quotes, doubled quotes, delimiters and line breaks inside quotes', () => {
    const rows = parseCsv('a,"b, c","say ""hi""","line1\nline2"\n\n1,2,3,4\n', ',');
    expect(rows.map((r) => r.cells)).toEqual([
      ['a', 'b, c', 'say "hi"', 'line1\nline2'],
      ['1', '2', '3', '4'],
    ]);
  });

  it('keeps a stray quote inside an unquoted cell', () => {
    expect(parseCsv('5" screen,x', ',')[0]!.cells).toEqual(['5" screen', 'x']);
  });
});

describe('processCsv: valid files', () => {
  it('builds the tree, counts and preview for a clean file', () => {
    const r = processCsv(fixture('valid.csv'), opts);
    expect(r.valid).toBe(true);
    expect(r.errorCount).toBe(0);
    expect(r.rowCount).toBe(9);
    expect(r.preview!.counts).toEqual({
      topics: 2,
      subtopics: 3,
      sections: 4,
      notes: 4,
      questions: 5,
      byType: { note: 4, mcq: 2, true_false: 1, fill_blank: 1, flashcard: 1 },
    });
    // 4 sections at 2 sections a day (10 minutes).
    expect(r.preview!.estimatedDays).toBe(2);
    expect(r.preview!.sample).toHaveLength(5);
    const strings = r.tree!.topics[1]!.subtopics[0]!.sections[0]!.items[1]!;
    // Empty option D dropped; "B" still points to "str".
    expect(strings).toMatchObject({ type: 'mcq', options: ['list', 'str', 'dict'], answer: 'B' });
    expect(r.tree!.topics[0]!.subtopics[0]!.sections[0]!.items[0]).toMatchObject({
      type: 'note',
      answer: 'An array stores elements in contiguous memory, so index access is O(1).',
      explanation: null,
      sourceRow: 2,
    });
  });

  it('copes with a BOM, CRLF, intro text, code fences, semicolons and synonyms', () => {
    const r = processCsv(fixture('messy-semicolon.csv'), opts);
    expect(codes(r, 'error')).toEqual([]);
    expect(codes(r, 'warning')).toEqual(['TEXT_LINE_IGNORED']);
    const items = r.tree!.topics[0]!.subtopics[0]!.sections[0]!.items;
    expect(items.map((i) => i.type)).toEqual(['note', 'mcq', 'true_false']);
    // "(C)" with option B empty: re-lettered to B.
    expect(items[1]).toMatchObject({
      options: ['Nucleus', 'Mitochondria', 'Ribosome'],
      answer: 'B',
    });
    expect(items[2]).toMatchObject({ answer: 'TRUE', difficulty: 3 });
    expect(items[0]!.difficulty).toBe(1);
    expect(items[0]!.answer).toBe('Cells are the basic unit of life; all organisms have them.');
  });

  it('drops repeated headers from "continue" parts and keeps note line breaks', () => {
    const r = processCsv(fixture('continue-parts.txt'), opts);
    expect(r.valid).toBe(true);
    expect(r.issues.map((i) => `${i.row} ${i.code}`)).toEqual(['4 TEXT_LINE_IGNORED']);
    const sections = r.tree!.topics[0]!.subtopics[0]!.sections;
    expect(sections.map((s) => s.title)).toEqual(['Egypt', 'Rome']);
    expect(sections[0]!.items[0]!.answer).toBe('Egypt grew along the Nile.\nPyramids were tombs.');
    // Answer given as the option text.
    expect(sections[0]!.items[1]).toMatchObject({
      question: 'Which river? "The" one',
      answer: 'A',
    });
    // Row numbers count every line of the file from the header, like a spreadsheet.
    expect(sections[1]!.items[0]!.sourceRow).toBe(6);
  });

  it('accepts other answer spellings', () => {
    const row = (type: string, answer: string, opts4 = 'w,x,y,z') =>
      `1,T,1,S,1,X,${type},Q ${type} ${answer},${opts4},${answer},,1`;
    const csv = [
      HEADER,
      '1,T,1,S,1,X,note,N,,,,,Body,,1',
      row('mcq', 'b'),
      row('mcq', 'Option C'),
      row('mcq', 'D)'),
      row('mcq', '1'),
      row('true_false', 'F', ',,,'),
      row('true_false', '1', ',,,'),
    ].join('\n');
    const r = processCsv(csv, opts);
    expect(codes(r, 'error')).toEqual([]);
    expect(
      r.tree!.topics[0]!.subtopics[0]!.sections[0]!.items.slice(1).map((i) => i.answer),
    ).toEqual(['B', 'C', 'D', 'A', 'FALSE', 'TRUE']);
  });

  it('warns about gaps and duplicates but still imports', () => {
    const csv = [
      HEADER,
      '1,A,1,S,1,X,note,N,,,,,Body,,1',
      '1,A,1,S,1,X,flashcard,Same?,,,,,Yes,,1',
      '1,A,1,S,1,X,flashcard,same?,,,,,Yes,,1',
      '3,C,1,S,1,X,flashcard,Q,,,,,A,,1',
      '3,C,1,S,1,X,fill_blank,No gap here,a,,,,word,,9',
    ].join('\n');
    const r = processCsv(csv, opts);
    expect(r.valid).toBe(true);
    expect(codes(r, 'warning').sort()).toEqual(
      [
        'DIFFICULTY_INVALID',
        'DUPLICATE_ITEM',
        'FILL_BLANK_NO_GAP',
        'NUMBER_GAP',
        'OPTIONS_IGNORED',
        'SECTION_NO_NOTE',
      ].sort(),
    );
    expect(r.tree!.topics[0]!.subtopics[0]!.sections[0]!.items).toHaveLength(2);
    expect(r.tree!.topics.map((t) => t.title)).toEqual(['A', 'C']);
  });
});

describe('processCsv: errors', () => {
  it('reports every problem with its row, in one pass', () => {
    const r = processCsv(fixture('errors.csv'), opts);
    expect(r.valid).toBe(false);
    expect(r.tree).toBeNull();
    expect(r.preview).toBeNull();
    const byRow = r.issues.map((i) => `${i.row ?? '-'} ${i.level} ${i.code}`);
    expect(byRow).toEqual([
      '1 warning HEADER_UNKNOWN_COLUMN',
      '3 error MCQ_ANSWER_INVALID',
      '4 error TF_ANSWER_INVALID',
      '4 error NAME_MISMATCH',
      '5 error INVALID_TYPE',
      '6 error INVALID_NUMBER',
      '7 error SECTION_NO_QUESTIONS',
      '8 error REQUIRED_EMPTY',
      '9 error MCQ_TOO_FEW_OPTIONS',
    ]);
    expect(r.issues.find((i) => i.code === 'MCQ_ANSWER_INVALID')!.message).toBe(
      '"answer" is "E", but for mcq it must be the letter of a filled option (A, B).',
    );
    expect(r.issues.find((i) => i.code === 'NAME_MISMATCH')!.message).toContain(
      'named "Strings" here but "Arrays" on row 2',
    );
  });

  it('stops early when the header is missing or incomplete', () => {
    expect(codes(processCsv('', opts))).toEqual(['EMPTY_FILE']);
    expect(codes(processCsv('just some text\nand more', opts))).toEqual(['HEADER_NOT_FOUND']);
    const noAnswer = HEADER.replace(',answer', ',solution');
    const r = processCsv(`${noAnswer}\n1,T,1,S,1,X,note,N,,,,,Body,,1`, opts);
    expect(codes(r, 'error')).toEqual(['HEADER_MISSING_COLUMN']);
    expect(codes(processCsv(HEADER, opts))).toEqual(['EMPTY_FILE']);
  });

  it('rejects more than 5,000 rows', () => {
    const rows = Array.from({ length: 5001 }, (_, i) => `1,T,1,S,1,X,flashcard,Q${i},,,,,A,,1`);
    const r = processCsv([HEADER, ...rows].join('\n'), opts);
    expect(codes(r)).toEqual(['TOO_MANY_ROWS']);
    expect(r.rowCount).toBe(5001);
  });

  it('flags values over the length limits', () => {
    const long = 'x'.repeat(501);
    const r = processCsv(`${HEADER}\n1,T,1,S,1,X,flashcard,${long},,,,,A,,1`, opts);
    expect(codes(r, 'error')).toEqual(['TOO_LONG']);
  });
});

describe('buildFixPrompt', () => {
  it('lists errors only, with row numbers, capped at 30', () => {
    const r = processCsv(fixture('errors.csv'), opts);
    const prompt = buildFixPrompt(r.issues, r.errorCount);
    expect(prompt).toContain('- Row 3: "answer" is "E"');
    expect(prompt).not.toContain('HEADER_UNKNOWN_COLUMN');
    expect(prompt).not.toContain('Source');

    const many = Array.from({ length: 40 }, (_, i) => ({
      level: 'error' as const,
      code: 'REQUIRED_EMPTY' as const,
      row: i + 2,
      message: '"question" is empty.',
    }));
    const capped = buildFixPrompt(many, 52);
    expect(capped.match(/^- Row/gm)).toHaveLength(30);
    expect(capped).toContain('…and 22 more rows');
  });
});

describe('matchKeySource', () => {
  it('ignores case, punctuation and spacing', () => {
    expect(matchKeySource('Arrays', 'Two  Pointers', 'Pair-sum', 'What is O(n)?')).toBe(
      matchKeySource('arrays', 'two pointers', 'pair sum', 'what is o n'),
    );
  });
});
