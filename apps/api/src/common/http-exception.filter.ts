import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiErrorBody } from '@codequest/shared';
import type { Response } from 'express';
import { Sentry } from '../observability/sentry.js';

const DEFAULT_CODES: Record<number, string> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'RATE_LIMITED',
};

/**
 * Turns every thrown error into `{ error: { code, message, details } }`.
 * Throw `new HttpException({ code, message, details }, status)` to set a specific code.
 * Unknown errors become a 500 without leaking internals.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
      const body: ApiErrorBody = {
        error: {
          code:
            typeof obj.code === 'string' ? obj.code : (DEFAULT_CODES[status] ?? `HTTP_${status}`),
          message:
            typeof obj.message === 'string'
              ? obj.message
              : typeof raw === 'string'
                ? raw
                : exception.message,
          ...(obj.details !== undefined ? { details: obj.details } : {}),
        },
      };
      const retryAfter = (obj.details as { retryAfterSeconds?: unknown } | undefined)
        ?.retryAfterSeconds;
      if (status === 429 && typeof retryAfter === 'number') {
        res.setHeader('Retry-After', String(retryAfter));
      }
      res.status(status).json(body);
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    // A no-op unless Sentry was initialised (SENTRY_DSN set).
    Sentry.captureException(exception);
    const body: ApiErrorBody = {
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
    };
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }
}
