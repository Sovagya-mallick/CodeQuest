'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { FullPageSpinner } from './AuthShell';
import { useAuth } from './AuthProvider';
import { safeNext } from './use-redirect-when-signed-in';

/** Google sign-in lands here with the refresh cookie set; swap it for a session. */
export function AuthCallback() {
  const { reloadSession } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void reloadSession().then((user) => {
      router.replace(user ? next : '/login?error=google');
    });
  }, [reloadSession, router, next]);

  return <FullPageSpinner label="Signing you in…" />;
}
