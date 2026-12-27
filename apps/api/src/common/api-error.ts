import { HttpException } from '@nestjs/common';

/** Throws-ready error with a specific `code` in the standard error body (LLD section 10.1). */
export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): HttpException {
  return new HttpException(
    { code, message, ...(details === undefined ? {} : { details }) },
    status,
  );
}
