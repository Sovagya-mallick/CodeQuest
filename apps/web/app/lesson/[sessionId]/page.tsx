import type { Metadata } from 'next';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { LessonPlayer } from '@/features/lesson/LessonPlayer';

export const metadata: Metadata = { title: 'Lesson' };

export default async function LessonPage({ params }: PageProps<'/lesson/[sessionId]'>) {
  const { sessionId } = await params;
  return (
    <RequireAuth>
      <main className="min-h-dvh bg-body px-4">
        <div className="mx-auto max-w-2xl">
          <LessonPlayer key={sessionId} sessionId={sessionId} />
        </div>
      </main>
    </RequireAuth>
  );
}
