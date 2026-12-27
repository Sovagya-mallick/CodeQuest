// Types for the CSV import pipeline (LLD sections 5.2–5.4).
import type { ItemType } from '../constants.js';

export type IssueLevel = 'error' | 'warning';

export type IssueCode =
  // file level
  | 'EMPTY_FILE'
  | 'TOO_MANY_ROWS'
  | 'HEADER_NOT_FOUND'
  | 'HEADER_MISSING_COLUMN'
  | 'HEADER_UNKNOWN_COLUMN'
  // per row
  | 'REQUIRED_EMPTY'
  | 'INVALID_NUMBER'
  | 'INVALID_TYPE'
  | 'MCQ_TOO_FEW_OPTIONS'
  | 'MCQ_ANSWER_INVALID'
  | 'MCQ_DUPLICATE_OPTIONS'
  | 'TF_ANSWER_INVALID'
  | 'FILL_BLANK_NO_GAP'
  | 'TOO_LONG'
  | 'OPTIONS_IGNORED'
  | 'DIFFICULTY_INVALID'
  | 'EXTRA_CELLS'
  | 'TEXT_LINE_IGNORED'
  // across rows
  | 'NAME_MISMATCH'
  | 'DUPLICATE_NAME'
  | 'SECTION_NO_QUESTIONS'
  | 'SECTION_NO_NOTE'
  | 'DUPLICATE_ITEM'
  | 'NUMBER_GAP';

export interface ImportIssue {
  level: IssueLevel;
  code: IssueCode;
  /** Row in the learner's file, counted like a spreadsheet: header = row 1. */
  row?: number;
  /** Canonical column name. */
  column?: string;
  /** The offending value, cut to 80 characters. */
  value?: string;
  message: string;
}

export interface ParsedItem {
  type: ItemType;
  /** Note title for notes. */
  question: string;
  /** mcq only: 2–4 options, re-lettered A.. in order. */
  options: string[] | null;
  /** mcq: 'A'..'D'; true_false: 'TRUE'/'FALSE'; note: the body; otherwise the answer text. */
  answer: string;
  explanation: string | null;
  difficulty: 1 | 2 | 3;
  sourceRow: number;
}

export interface ParsedSection {
  title: string;
  items: ParsedItem[];
}
export interface ParsedSubtopic {
  title: string;
  sections: ParsedSection[];
}
export interface ParsedTopic {
  title: string;
  subtopics: ParsedSubtopic[];
}

/** The normalized roadmap, sorted by the CSV's numbers (positions are the array order). */
export interface ParsedTree {
  topics: ParsedTopic[];
}

export interface ImportCounts {
  topics: number;
  subtopics: number;
  sections: number;
  notes: number;
  questions: number;
  byType: Record<ItemType, number>;
}

export interface ImportPreview {
  counts: ImportCounts;
  /** Days to finish at the learner's pace (one section ≈ 5 minutes). */
  estimatedDays: number;
  topics: Array<{
    no: number;
    title: string;
    subtopics: Array<{
      no: number;
      title: string;
      sections: Array<{ no: number; title: string; items: number }>;
    }>;
  }>;
  /** A few questions spread across the path, so the learner can check quality. */
  sample: Array<{ type: ItemType; question: string; options: string[] | null; answer: string }>;
}

export interface ProcessResult {
  /** True when there are no errors (warnings are fine). */
  valid: boolean;
  /** Data rows found (excluding header rows). */
  rowCount: number;
  issues: ImportIssue[];
  errorCount: number;
  warningCount: number;
  /** Present only when valid. */
  tree: ParsedTree | null;
  preview: ImportPreview | null;
}
