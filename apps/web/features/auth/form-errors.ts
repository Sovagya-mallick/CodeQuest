import { ApiError } from '@/lib/api';

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

/** First message per field from a failed Zod parse. */
export function zodFieldErrors<K extends string>(
  issues: {
    path: PropertyKey[];
    message: string;
  }[],
): FieldErrors<K> {
  const out: FieldErrors<K> = {};
  for (const issue of issues) {
    const key = String(issue.path[0]) as K;
    out[key] ??= issue.message;
  }
  return out;
}

/** Splits an API error into per-field messages and one form-level message. */
export function describeError<K extends string>(
  error: unknown,
): { fields: FieldErrors<K>; form: string | null } {
  if (error instanceof ApiError) {
    const fields = error.fieldErrors() as FieldErrors<K>;
    return { fields, form: Object.keys(fields).length > 0 ? null : error.message };
  }
  return { fields: {}, form: 'Something went wrong. Please try again.' };
}

export const fieldStatus = (message: string | undefined) =>
  message ? ({ type: 'error', message } as const) : undefined;
