'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from './AuthProvider';

/** Same rule as the API: only same-site relative paths. */
export function safeNext(next: string | null, fallback = '/learn'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) {
    return fallback;
  }
  return next;
}

/** On guest-only pages (login, signup): sends signed-in learners on to `?next=`. */
export function useRedirectWhenSignedIn(): string {
  const { status } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  useEffect(() => {
    if (status === 'authenticated') router.replace(next);
  }, [status, next, router]);
  return next;
}
