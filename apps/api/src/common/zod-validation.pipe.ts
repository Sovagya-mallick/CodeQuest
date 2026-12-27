import { HttpStatus, type PipeTransform } from '@nestjs/common';
import { apiError } from './api-error.js';

/**
 * The part of a Zod schema this pipe uses. Typed structurally, so the API
 * doesn't need its own copy of zod: schemas come from @codequest/shared.
 */
interface SafeParser<T> {
  safeParse(value: unknown):
    | { success: true; data: T }
    | {
        success: false;
        error: { issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }> };
      };
}

/**
 * Validates a request body (or query) with a shared Zod schema and returns the
 * parsed value. Failures become 400 VALIDATION_ERROR with the issues as details.
 * Usage: `@Body(new ZodValidationPipe(loginRequestSchema)) body: LoginRequest`
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: SafeParser<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    const issues = result.error.issues;
    throw apiError(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_ERROR',
      issues[0]?.message ?? 'Invalid request.',
      issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })),
    );
  }
}
