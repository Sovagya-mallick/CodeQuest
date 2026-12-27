import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthCallback } from '@/features/auth/AuthCallback';

export const metadata: Metadata = { title: 'Signing in' };

export default function Page() {
  // Suspense: the form reads ?next= / ?error= with useSearchParams.
  return (
    <Suspense>
      <AuthCallback />
    </Suspense>
  );
}
