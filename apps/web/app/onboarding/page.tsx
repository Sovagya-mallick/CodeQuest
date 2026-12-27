import type { Metadata } from 'next';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { OnboardingFlow } from '@/features/onboarding/OnboardingFlow';

export const metadata: Metadata = { title: 'Get started' };

export default function OnboardingPage() {
  return (
    <RequireAuth>
      <main className="min-h-screen bg-body px-4 py-10">
        <div className="mx-auto max-w-2xl">
          <OnboardingFlow />
        </div>
      </main>
    </RequireAuth>
  );
}
