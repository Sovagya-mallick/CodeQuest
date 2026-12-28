import type { Metadata } from 'next';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { ProfileView } from '@/features/stats/ProfileView';

export const metadata: Metadata = { title: 'Profile' };

export default function ProfilePage() {
  return (
    <RequireAuth>
      <main className="min-h-screen bg-body px-4 py-10">
        <div className="mx-auto max-w-3xl">
          <ProfileView />
        </div>
      </main>
    </RequireAuth>
  );
}
