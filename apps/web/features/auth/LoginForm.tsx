'use client';

import { loginRequestSchema } from '@codequest/shared';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Banner, Button, FormLayout, Link, Text, TextInput, VStack } from '@/components/ui';
import { AuthShell } from './AuthShell';
import { useAuth } from './AuthProvider';
import { describeError, type FieldErrors, fieldStatus, zodFieldErrors } from './form-errors';
import { GoogleButton } from './GoogleButton';
import { useRedirectWhenSignedIn } from './use-redirect-when-signed-in';

type Field = 'email' | 'password';

const REDIRECT_ERRORS: Record<string, string> = {
  google: 'Google sign-in did not finish. Please try again.',
  google_unverified: 'Your Google account email is not verified, so we cannot use it to sign in.',
  google_unavailable: 'Google sign-in is not set up on this server yet. Use email and password.',
  rate_limited: 'Too many attempts. Please wait a minute and try again.',
};

export function LoginForm() {
  const { login } = useAuth();
  const next = useRedirectWhenSignedIn();
  const redirectError = useSearchParams().get('error');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(
    redirectError ? (REDIRECT_ERRORS[redirectError] ?? REDIRECT_ERRORS.google!) : null,
  );
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const parsed = loginRequestSchema.safeParse({ email, password });
    if (!parsed.success) return setFieldErrors(zodFieldErrors(parsed.error.issues));
    setFieldErrors({});
    setSubmitting(true);
    try {
      await login(parsed.data); // the redirect hook moves on once signed in
    } catch (error) {
      const { fields, form } = describeError<Field>(error);
      setFieldErrors(fields);
      setFormError(form);
      setSubmitting(false);
    }
  }

  return (
    <AuthShell title="Welcome back" pipMessage="Ready to keep your streak going?">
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
            status={fieldStatus(fieldErrors.email)}
            hasAutoFocus
          />
          <TextInput
            label="Password"
            type="password"
            htmlName="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            status={fieldStatus(fieldErrors.password)}
          />
          <Link href="/forgot-password" type="supporting">
            Forgot your password?
          </Link>
          <Button
            type="submit"
            label="Log in"
            variant="primary"
            width="100%"
            isLoading={submitting}
          />
        </FormLayout>
      </form>
      <GoogleButton next={next} label="Continue with Google" />
      <VStack gap={1}>
        <Text type="supporting" color="secondary">
          New to CodeQuest?{' '}
          <Link href={`/signup${next !== '/learn' ? `?next=${encodeURIComponent(next)}` : ''}`}>
            Create an account
          </Link>
        </Text>
      </VStack>
    </AuthShell>
  );
}
