import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SignupForm } from '@/features/auth/SignupForm';

export const metadata: Metadata = { title: 'Sign up' };

export default function Page() {
  // Suspense: the form reads ?next= / ?error= with useSearchParams.
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}
