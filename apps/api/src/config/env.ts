import { type ApiEnv, apiEnvSchema, parseEnv } from '@codequest/shared';

/** Injection token for the validated API environment. */
export const API_ENV = Symbol('API_ENV');

export function loadApiEnv(source: Record<string, string | undefined> = process.env): ApiEnv {
  return parseEnv(apiEnvSchema, source);
}
