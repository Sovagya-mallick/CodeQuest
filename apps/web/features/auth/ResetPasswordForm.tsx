'use client';

import { newPasswordSchema, PASSWORD_RULES } from '@codequest/shared';
import { useState } from 'react';
import { Banner, Button, FormLayout, Link, Text, TextInput } from '@/components/ui';
import { api } from '@/lib/api';
import { useHashParam } from '@/lib/use-hash-param';
import { AuthShell } from './AuthShell';
import { describeError, fieldStatus } from './form-errors';

export function ResetPasswordForm() {
  const token = useHashParam('token');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const parsed = newPasswordSchema.safeParse(password);
    const next = {
      password: parsed.success ? undefined : parsed.error.issues[0]?.message,
      confirm: password === confirm ? undefined : 'The passwords do not match.',
    };
    setErrors(next);
    if (next.password || next.confirm || !token) return;
    setSubmitting(true);
    try {
      await api('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword: password },
        auth: false,
      });
      setDone(true);
    } catch (error) {
      setFormError(describeError(error).form ?? 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <AuthShell title="Password changed" pipMessage="All set! Let's get back to learning.">
        <Text type="body">
          Your new password is saved, and you were signed out on all devices for safety.
        </Text>
        <Button label="Log in" variant="primary" href="/login" width="100%" />
      </AuthShell>
    );
  }

  if (token === null) {
    return (
      <AuthShell title="Choose a new password">
        <Banner
          status="warning"
          title="This page needs the link from your email"
          description="Open the reset link we emailed you, or request a new one."
        />
        <Link href="/forgot-password">Request a new link</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password">
      <form onSubmit={onSubmit} noValidate>
        <FormLayout>
          {formError ? (
            <Banner
              status="error"
              title={formError}
              endContent={<Link href="/forgot-password">Request a new link</Link>}
            />
          ) : null}
          <TextInput
            label="New password"
            type="password"
            htmlName="new-password"
            autoComplete="new-password"
            description={`At least ${PASSWORD_RULES.minLength} characters.`}
            value={password}
            onChange={setPassword}
            status={fieldStatus(errors.password)}
            hasAutoFocus
          />
          <TextInput
            label="Confirm new password"
            type="password"
            htmlName="confirm-password"
            autoComplete="new-password"
            value={confirm}
            onChange={setConfirm}
            status={fieldStatus(errors.confirm)}
          />
          <Button
            type="submit"
            label="Save new password"
            variant="primary"
            width="100%"
            isLoading={submitting}
          />
        </FormLayout>
      </form>
    </AuthShell>
  );
}
