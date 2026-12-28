import { type DynamicModule, Module } from '@nestjs/common';
import type { WorkerEnv } from '@codequest/shared';
import { LoggerModule } from 'nestjs-pino';
import { WORKER_ENV } from './config/env.js';
import { PrismaService } from './database/prisma.service.js';
import { SystemProcessor } from './queues/system.processor.js';

@Module({})
export class WorkerModule {
  static register(env: WorkerEnv): DynamicModule {
    return {
      module: WorkerModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: {
            level: env.LOG_LEVEL,
            transport:
              env.NODE_ENV === 'development'
                ? { target: 'pino-pretty', options: { singleLine: true } }
                : undefined,
          },
        }),
      ],
      providers: [{ provide: WORKER_ENV, useValue: env }, PrismaService, SystemProcessor],
    };
  }
}
