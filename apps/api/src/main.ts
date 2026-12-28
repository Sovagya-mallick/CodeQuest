import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { EnvValidationError } from '@codequest/shared';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { loadApiEnv } from './config/env.js';
import { configureApp } from './configure-app.js';
import { initSentry } from './observability/sentry.js';

async function bootstrap(): Promise<void> {
  let env;
  try {
    env = loadApiEnv();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
  initSentry(env);

  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(env), {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.disable('x-powered-by');
  // Real client IP for rate limits when running behind a proxy (LLD section 10.4).
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  configureApp(app, env);
  app.enableShutdownHooks();

  await app.listen(env.API_PORT);
  app.get(Logger).log(`API listening on http://localhost:${env.API_PORT}`, 'Bootstrap');
}

void bootstrap();
