import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/features/auth/LoginForm';

export const metadata: Metadata = { title: 'Log in' };

export default function Page() {
  // Suspense: the form reads ?next= / ?error= with useSearchParams.
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
