import type { Metadata } from 'next';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { MyPaths } from '@/features/paths/MyPaths';

export const metadata: Metadata = { title: 'My paths' };

export default function MyPathsPage() {
  return (
    <RequireAuth>
      <main className="min-h-screen bg-body px-4 py-10">
        <div className="mx-auto max-w-2xl">
          <MyPaths />
        </div>
      </main>
    </RequireAuth>
  );
}
