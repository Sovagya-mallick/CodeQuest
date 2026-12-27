import type { Metadata } from 'next';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { LearnHome } from '@/features/learn/LearnHome';

export const metadata: Metadata = { title: 'Learn' };

export default function LearnPage() {
  return (
    <RequireAuth>
      <main className="min-h-screen bg-body px-4 py-10">
        <div className="mx-auto max-w-2xl">
          <LearnHome />
        </div>
      </main>
    </RequireAuth>
  );
}
