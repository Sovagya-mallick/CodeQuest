import type { Metadata } from 'next';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { PathSetup } from '@/features/paths/PathSetup';

export const metadata: Metadata = { title: 'Set up your path' };

export default async function PathSetupPage({ params }: PageProps<'/paths/[id]/setup'>) {
  const { id } = await params;
  return (
    <RequireAuth>
      <main className="min-h-screen bg-body px-4 py-10">
        <div className="mx-auto max-w-3xl">
          <PathSetup pathId={id} />
        </div>
      </main>
    </RequireAuth>
  );
}
