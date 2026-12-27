// The only way the web app talks to the API (LLD section 13.3).
// - The access token lives in memory only, never in localStorage.
// - The refresh token is an httpOnly cookie the browser sends to /api/v1/auth.
// - On a 401, the client refreshes once (shared between parallel calls) and retries.
import type { ApiErrorBody, RefreshResponse } from '@codequest/shared';
import { API_BASE, publicEnv } from './env';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Field-level messages from a VALIDATION_ERROR, keyed by field name. */
  fieldErrors(): Record<string, string> {
    if (this.code !== 'VALIDATION_ERROR' || !Array.isArray(this.details)) return {};
    const out: Record<string, string> = {};
    for (const issue of this.details as { path?: string; message?: string }[]) {
      if (issue.path && issue.message && !out[issue.path]) out[issue.path] = issue.message;
    }
    return out;
  }
}

let accessToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function hasAccessToken(): boolean {
  return accessToken !== null;
}

async function send(path: string, init: RequestInit, withToken: boolean): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (withToken && accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  try {
    return await fetch(`${API_BASE}${path}`, { ...init, headers, credentials: 'include' });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      process.env.NODE_ENV === 'development'
        ? `Could not reach the API at ${publicEnv.NEXT_PUBLIC_API_URL}. Is it running?`
        : 'Could not reach CodeQuest. Check your connection.',
    );
  }
}

async function toError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
  return new ApiError(
    res.status,
    body?.error.code ?? `HTTP_${res.status}`,
    body?.error.message ?? 'Something went wrong. Please try again.',
    body?.error.details,
  );
}

/**
 * Swaps the refresh cookie for a new access token. Returns null when the
 * learner is not signed in. Parallel callers share one request.
 */
export function refreshAccessToken(): Promise<string | null> {
  refreshInFlight ??= (async () => {
    try {
      const res = await send('/auth/refresh', { method: 'POST' }, false);
      if (!res.ok) {
        accessToken = null;
        return null;
      }
      accessToken = ((await res.json()) as RefreshResponse).accessToken;
      return accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Send this as the raw body instead of JSON (file uploads). */
  rawBody?: { data: Blob | string; contentType: string };
  /** Send the access token and refresh on 401. Default true. */
  auth?: boolean;
}

/** Calls the API and returns the parsed JSON (undefined for 204). Throws ApiError. */
export async function api<T = void>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, rawBody, auth = true } = options;
  const init: RequestInit = rawBody
    ? { method, body: rawBody.data, headers: { 'Content-Type': rawBody.contentType } }
    : { method, body: body === undefined ? undefined : JSON.stringify(body) };

  let res = await send(path, init, auth);
  if (res.status === 401 && auth) {
    if (await refreshAccessToken()) res = await send(path, init, true);
  }
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Full URL for a browser redirect to the API (Google sign-in). */
export function apiUrl(path: string, params: Record<string, string> = {}): string {
  const query = new URLSearchParams(params).toString();
  return `${API_BASE}${path}${query ? `?${query}` : ''}`;
}
