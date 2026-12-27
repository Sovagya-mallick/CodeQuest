'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { FullPageSpinner } from './AuthShell';
import { useAuth } from './AuthProvider';

/**
 * Shows its children only to signed-in learners; others go to /login and come
 * back afterwards. The API still checks every request: this is only for UX.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'anonymous') router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  if (status !== 'authenticated') return <FullPageSpinner />;
  return <>{children}</>;
}
