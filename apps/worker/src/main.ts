import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { EnvValidationError } from '@codequest/shared';
import { Logger } from 'nestjs-pino';
import { loadWorkerEnv } from './config/env.js';
import { initSentry } from './sentry.js';
import { WorkerModule } from './worker.module.js';

async function bootstrap(): Promise<void> {
  let env;
  try {
    env = loadWorkerEnv();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
  initSentry(env);

  // Standalone application context: no HTTP server, just providers and lifecycle hooks.
  const app = await NestFactory.createApplicationContext(WorkerModule.register(env), {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  app.get(Logger).log('Worker started', 'Bootstrap');
}

void bootstrap();
