import type { Metadata } from 'next';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { SettingsForm } from '@/features/settings/SettingsForm';

export const metadata: Metadata = { title: 'Settings' };

export default function SettingsPage() {
  return (
    <RequireAuth>
      <main className="min-h-screen bg-body px-4 py-10">
        <div className="mx-auto max-w-2xl">
          <SettingsForm />
        </div>
      </main>
    </RequireAuth>
  );
}
