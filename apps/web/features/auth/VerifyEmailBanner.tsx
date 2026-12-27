'use client';

import { useState } from 'react';
import { Banner, Button } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from './AuthProvider';
import { describeError } from './form-errors';

/** Reminds learners with an unconfirmed email, with a resend button. */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | { error: string }>('idle');
  if (!user || user.emailVerified) return null;

  async function resend() {
    setState('sending');
    try {
      await api('/auth/resend-verification', { method: 'POST' });
      setState('sent');
    } catch (error) {
      setState({ error: describeError(error).form ?? 'Could not send the email.' });
    }
  }

  return (
    <Banner
      status={typeof state === 'object' ? 'error' : 'info'}
      title={
        state === 'sent'
          ? `Sent! Check ${user.email}.`
          : typeof state === 'object'
            ? state.error
            : 'Please confirm your email'
      }
      description={
        state === 'sent'
          ? undefined
          : `We sent a link to ${user.email}. It lets you reset your password if you forget it.`
      }
      endContent={
        state === 'sent' ? undefined : (
          <Button
            label="Resend email"
            variant="ghost"
            size="sm"
            isLoading={state === 'sending'}
            onClick={() => void resend()}
          />
        )
      }
    />
  );
}
