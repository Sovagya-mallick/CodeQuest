import type { Metadata } from 'next';
import { VerifyEmail } from '@/features/auth/VerifyEmail';

export const metadata: Metadata = { title: 'Confirm email', referrer: 'no-referrer' };

export default function Page() {
  return <VerifyEmail />;
}
