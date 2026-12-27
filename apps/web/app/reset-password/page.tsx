import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/features/auth/ResetPasswordForm';

export const metadata: Metadata = { title: 'Reset password', referrer: 'no-referrer' };

export default function Page() {
  return <ResetPasswordForm />;
}
