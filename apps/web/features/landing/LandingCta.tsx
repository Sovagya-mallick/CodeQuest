'use client';

import { Button, HStack } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';

/** Sign-up buttons for guests; "Continue learning" for signed-in learners. */
export function LandingCta({ size = 'lg' }: { size?: 'md' | 'lg' }) {
  const { status } = useAuth();
  if (status === 'authenticated') {
    return (
      <HStack gap={3} wrap="wrap">
        <Button label="Continue learning" variant="primary" size={size} href="/learn" />
      </HStack>
    );
  }
  return (
    <HStack gap={3} wrap="wrap">
      <Button label="Get started, it's free" variant="primary" size={size} href="/signup" />
      <Button label="I already have an account" variant="secondary" size={size} href="/login" />
    </HStack>
  );
}
