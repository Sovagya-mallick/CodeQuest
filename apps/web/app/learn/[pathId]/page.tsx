import type { Metadata } from 'next';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { PathView } from '@/features/path/PathView';

export const metadata: Metadata = { title: 'Your path' };

export default async function PathPage({ params }: PageProps<'/learn/[pathId]'>) {
  const { pathId } = await params;
  return (
    <RequireAuth>
      <main className="min-h-screen bg-body px-4 pb-16">
        <div className="mx-auto max-w-2xl">
          <PathView pathId={pathId} />
        </div>
      </main>
    </RequireAuth>
  );
}
