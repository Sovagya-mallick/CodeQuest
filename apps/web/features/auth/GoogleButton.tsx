'use client';

import { Button, Divider } from '@/components/ui';
import { useAuth } from './AuthProvider';

export function GoogleButton({ next, label }: { next: string; label: string }) {
  const { loginWithGoogle } = useAuth();
  return (
    <>
      <Divider label="or" />
      <Button
        label={label}
        variant="secondary"
        width="100%"
        onClick={() => loginWithGoogle(next)}
      />
    </>
  );
}
