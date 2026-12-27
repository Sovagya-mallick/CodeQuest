'use client';

import { useEffect, useRef, useState } from 'react';
import { Banner, Button, Link, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { useHashParam } from '@/lib/use-hash-param';
import { AuthShell } from './AuthShell';
import { useAuth } from './AuthProvider';
import { describeError } from './form-errors';

type Result = { kind: 'ok' } | { kind: 'error'; message: string };

export function VerifyEmail() {
  const token = useHashParam('token');
  const { status, reloadSession } = useAuth();
  const [result, setResult] = useState<Result | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true; // tokens are single-use; don't send twice in Strict Mode
    api('/auth/verify-email', { method: 'POST', body: { token }, auth: false })
      .then(async () => {
        setResult({ kind: 'ok' });
        await reloadSession();
      })
      .catch((error: unknown) =>
        setResult({
          kind: 'error',
          message: describeError(error).form ?? 'This link is invalid or has expired.',
        }),
      );
  }, [token, reloadSession]);

  const continueHref = status === 'authenticated' ? '/learn' : '/login';

  if (result?.kind === 'ok') {
    return (
      <AuthShell title="Email confirmed" pipMessage="Yay! You're all verified.">
        <Text type="body">Thanks! Your email address is confirmed.</Text>
        <Button label="Continue" variant="primary" href={continueHref} width="100%" />
      </AuthShell>
    );
  }

  if (result?.kind === 'error' || token === null) {
    return (
      <AuthShell title="Confirm your email">
        <Banner
          status="warning"
          title={result?.kind === 'error' ? result.message : 'Open the link from your email'}
          description="You can send a new confirmation email from your home page after logging in."
        />
        <Link href={continueHref}>Continue</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Confirming your email…">
      <Text type="body" color="secondary">
        One moment.
      </Text>
    </AuthShell>
  );
}
