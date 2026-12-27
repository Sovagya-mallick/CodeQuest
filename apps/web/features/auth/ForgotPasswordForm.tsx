'use client';

import { forgotPasswordRequestSchema } from '@codequest/shared';
import { useState } from 'react';
import { Banner, Button, FormLayout, Link, Text, TextInput } from '@/components/ui';
import { api } from '@/lib/api';
import { AuthShell } from './AuthShell';
import { describeError, fieldStatus } from './form-errors';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const parsed = forgotPasswordRequestSchema.safeParse({ email });
    if (!parsed.success) return setEmailError(parsed.error.issues[0]?.message);
    setEmailError(undefined);
    setSubmitting(true);
    try {
      await api('/auth/forgot-password', { method: 'POST', body: parsed.data, auth: false });
      setSentTo(parsed.data.email);
    } catch (error) {
      setFormError(describeError(error).form ?? 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (sentTo) {
    return (
      <AuthShell title="Check your email" pipMessage="I sent it as fast as my paws allow!">
        <Text type="body">
          If an account exists for <strong>{sentTo}</strong>, we sent a link to choose a new
          password. It works for 1 hour.
        </Text>
        <Link href="/login">Back to log in</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your email and we will send you a link to choose a new one."
    >
      <form onSubmit={onSubmit} noValidate>
        <FormLayout>
          {formError ? <Banner status="error" title={formError} /> : null}
          <TextInput
            label="Email"
            type="email"
            htmlName="email"
            autoComplete="email"
            value={email}
            onChange={setEmail}
            status={fieldStatus(emailError)}
            hasAutoFocus
          />
          <Button
            type="submit"
            label="Send reset link"
            variant="primary"
            width="100%"
            isLoading={submitting}
          />
        </FormLayout>
      </form>
      <Link href="/login">Back to log in</Link>
    </AuthShell>
  );
}
