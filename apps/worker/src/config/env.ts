import { parseEnv, type WorkerEnv, workerEnvSchema } from '@codequest/shared';

/** Injection token for the validated worker environment. */
export const WORKER_ENV = Symbol('WORKER_ENV');

export function loadWorkerEnv(source: Record<string, string | undefined> = process.env): WorkerEnv {
  return parseEnv(workerEnvSchema, source);
}
