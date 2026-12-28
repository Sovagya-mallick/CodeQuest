import type { Metadata } from 'next';
import { Pip } from '@/components/pip/Pip';
import { ReloadButton } from '@/features/pwa/ReloadButton';

export const metadata: Metadata = { title: 'Offline' };

/** Shown by the service worker when a page can't load without a connection. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-body px-4">
      <div className="flex max-w-md flex-col items-center gap-5 text-center">
        <Pip size="lg" mood="sleep" />
        <h1 className="text-2xl font-bold text-primary">You’re offline</h1>
        <p className="text-secondary">
          Lessons need an internet connection. Pip will be right here when you’re back online.
        </p>
        <ReloadButton />
      </div>
    </main>
  );
}
