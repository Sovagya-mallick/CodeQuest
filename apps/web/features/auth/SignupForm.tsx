'use client';

import { PASSWORD_RULES, signupRequestSchema } from '@codequest/shared';
import { useState } from 'react';
import { Banner, Button, FormLayout, Link, Text, TextInput } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { browserTimeZone } from '@/lib/timezone';
import { AuthShell } from './AuthShell';
import { useAuth } from './AuthProvider';
import { describeError, type FieldErrors, fieldStatus, zodFieldErrors } from './form-errors';
import { GoogleButton } from './GoogleButton';
import { useRedirectWhenSignedIn } from './use-redirect-when-signed-in';

type Field = 'name' | 'email' | 'password';

export function SignupForm() {
  const { signup } = useAuth();
  const next = useRedirectWhenSignedIn();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const parsed = signupRequestSchema.safeParse({
      name,
      email,
      password,
      timezone: browserTimeZone(),
    });
    if (!parsed.success) return setFieldErrors(zodFieldErrors(parsed.error.issues));
    setFieldErrors({});
    setSubmitting(true);
    try {
      await signup(parsed.data);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'EMAIL_IN_USE') {
        setFieldErrors({ email: error.message });
      } else {
        const { fields, form } = describeError<Field>(error);
        setFieldErrors(fields);
        setFormError(form);
      }
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Free, forever. Your streak starts today."
      pipMessage="Hi, I am Pip! Let's set you up."
    >
      <form onSubmit={onSubmit} noValidate>
        <FormLayout>
          {formError ? <Banner status="error" title={formError} /> : null}
          <TextInput
            label="Name"
            htmlName="name"
            autoComplete="name"
            placeholder="How Pip should call you"
            value={name}
            onChange={setName}
            status={fieldStatus(fieldErrors.name)}
            hasAutoFocus
          />
          <TextInput
            label="Email"
            type="email"
            htmlName="email"
            autoComplete="email"
            value={email}
            onChange={setEmail}
            status={fieldStatus(fieldErrors.email)}
          />
          <TextInput
            label="Password"
            type="password"
            htmlName="new-password"
            autoComplete="new-password"
            description={`At least ${PASSWORD_RULES.minLength} characters. A short sentence works well.`}
            value={password}
            onChange={setPassword}
            status={fieldStatus(fieldErrors.password)}
          />
          <Button
            type="submit"
            label="Create account"
            variant="primary"
            width="100%"
            isLoading={submitting}
          />
        </FormLayout>
      </form>
      <GoogleButton next={next} label="Sign up with Google" />
      <Text type="supporting" color="secondary">
        Already have an account?{' '}
        <Link href={`/login${next !== '/learn' ? `?next=${encodeURIComponent(next)}` : ''}`}>
          Log in
        </Link>
      </Text>
    </AuthShell>
  );
}
