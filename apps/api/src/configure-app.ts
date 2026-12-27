import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type ApiEnv, IMPORT_LIMITS } from '@codequest/shared';
import { HttpExceptionFilter } from './common/http-exception.filter.js';

/** Settings shared by the real server (main.ts) and API tests. */
export function configureApp(app: INestApplication, env: Pick<ApiEnv, 'WEB_ORIGIN'>): void {
  app.setGlobalPrefix('api/v1', { exclude: ['health', 'health/ready'] });
  app.enableCors({ origin: env.WEB_ORIGIN, credentials: true });
  app.useGlobalFilters(new HttpExceptionFilter());
  // CSV uploads arrive as the raw request body (POST /imports). JSON bodies
  // keep Express's default 100 KB limit.
  (app as NestExpressApplication).useBodyParser('raw', {
    type: ['text/csv', 'text/plain'],
    limit: IMPORT_LIMITS.maxFileBytes,
  });
}
