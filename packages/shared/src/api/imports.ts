// Request and response types for CSV imports (LLD section 5).
import type { ImportIssue, ImportPreview } from '../csv/types.js';

export const IMPORT_STATUSES = [
  'processing',
  'failed',
  'ready_for_review',
  'confirmed',
  'discarded',
  'expired',
] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

/** A ready import must be confirmed within this time (LLD section 5.5). */
export const IMPORT_REVIEW_TTL_MS = 24 * 60 * 60 * 1000;
/** Issues stored per import; the counts are always the full totals. */
export const MAX_STORED_ISSUES = 200;

/** Upload: `POST /imports?pathId=…&fileName=…` with the file (or pasted text) as a `text/csv` body. */
export interface ImportResponse {
  id: string;
  pathId: string;
  status: ImportStatus;
  fileName: string;
  sizeBytes: number;
  promptVersion: string;
  rowCount: number | null;
  errorCount: number;
  warningCount: number;
  /** Up to 200, sorted by row. */
  issues: ImportIssue[];
  preview: ImportPreview | null;
  createdAt: string;
  /** When a ready import can no longer be confirmed. */
  expiresAt: string | null;
}

export interface FixPromptResponse {
  prompt: string;
}

export interface ConfirmImportResponse {
  pathId: string;
}

export const IMPORT_ERROR_CODES = {
  uploadEmpty: 'UPLOAD_EMPTY',
  uploadNotText: 'UPLOAD_NOT_TEXT',
  pathHasContent: 'PATH_HAS_CONTENT',
  importNotReady: 'IMPORT_NOT_READY',
  importExpired: 'IMPORT_EXPIRED',
} as const;

/** File names are shown back to the learner only; keep them short and printable. */
export function sanitizeFileName(name: string | undefined | null): string {
  const printable = [...(name ?? '')]
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join('');
  const cleaned = printable.replace(/[\\/]/g, '_').trim().slice(0, 120);
  return cleaned || 'pasted-text.csv';
}
