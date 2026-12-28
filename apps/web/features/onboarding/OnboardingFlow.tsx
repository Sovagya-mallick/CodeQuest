'use client';

import {
  FIELD_LIMITS,
  type Goal,
  type Level,
  localDateString,
  MAX_TARGET_DAYS,
  MINUTES_PER_DAY,
  type MinutesPerDay,
  onboardingRequestSchema,
  type OnboardingResponse,
  SUGGESTED_DAILY_GOAL,
} from '@codequest/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Pip } from '@/components/pip/Pip';
import {
  Banner,
  Button,
  Card,
  DateInput,
  HStack,
  Heading,
  type ISODateString,
  SegmentedControl,
  SegmentedControlItem,
  SelectableCard,
  SelectableCardGroup,
  Step,
  Stepper,
  Text,
  TextArea,
  TextInput,
  VStack,
} from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { describeError } from '@/features/auth/form-errors';
import { api } from '@/lib/api';
import { track } from '@/lib/analytics';
import { GOAL_OPTIONS, LEVEL_OPTIONS, MINUTES_LABELS } from './options';

const STEPS = ['Subject', 'Goal', 'Level', 'Daily time', 'Review'] as const;

const PIP_LINES = [
  'Hi, I am Pip! What do you want to learn?',
  'Nice choice! Why are you learning it?',
  'How much do you know already?',
  'A little every day beats a lot once a week.',
  'Looking good! Here is your plan.',
] as const;

interface Answers {
  subject: string;
  goal: Goal | null;
  level: Level | null;
  minutesPerDay: MinutesPerDay;
  targetDate: ISODateString | undefined;
  notes: string;
}

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * Onboarding steps (LLD section 4.1). "Create my plan" saves a draft path
 * (POST /onboarding) and opens its setup page with the AI prompt.
 */
export function OnboardingFlow() {
  const router = useRouter();
  const { user, reloadSession } = useAuth();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answers>({
    subject: '',
    goal: null,
    level: null,
    minutesPerDay: 10,
    targetDate: undefined,
    notes: '',
  });

  // Target dates are checked against the learner's own "today", like the API does.
  const today = localDateString(user?.timezone ?? 'UTC');
  const minDate = addDays(today, 1) as ISODateString;
  const maxDate = addDays(today, MAX_TARGET_DAYS) as ISODateString;

  const subject = answers.subject.trim();
  const canContinue = [
    subject.length >= 2 && subject.length <= FIELD_LIMITS.title,
    answers.goal !== null,
    answers.level !== null,
    true,
    answers.notes.length <= FIELD_LIMITS.pathNotes,
  ][step];

  const update = <K extends keyof Answers>(key: K, value: Answers[K]) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setError(null);
  };

  async function submit() {
    const parsed = onboardingRequestSchema.safeParse({
      ...answers,
      targetDate: answers.targetDate ?? null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check your answers.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { pathId } = await api<OnboardingResponse>('/onboarding', {
        method: 'POST',
        body: parsed.data,
      });
      track('onboarding_completed', {
        goal: parsed.data.goal,
        level: parsed.data.level,
        minutesPerDay: parsed.data.minutesPerDay,
        hasTargetDate: Boolean(parsed.data.targetDate),
      });
      void reloadSession(); // picks up the new active path and daily goal
      router.push(`/paths/${pathId}/setup`);
    } catch (err) {
      const { fields, form } = describeError(err);
      setError(form ?? Object.values(fields)[0] ?? 'Something went wrong. Please try again.');
      setSubmitting(false);
    }
  }

  const next = () => (step === STEPS.length - 1 ? void submit() : setStep(step + 1));
  const back = () => setStep(Math.max(0, step - 1));

  return (
    <VStack gap={6}>
      <Stepper activeStep={step} label="Onboarding progress" density="compact">
        {STEPS.map((label, index) => (
          <Step key={label} step={index} label={label} />
        ))}
      </Stepper>

      <Pip message={PIP_LINES[step]} />

      {error ? <Banner status="error" title={error} /> : null}

      <Card padding={6}>
        <VStack gap={5}>
          {step === 0 && (
            <TextInput
              label="Subject"
              description="Anything an AI can teach: DSA, biology, UPSC history, Spanish…"
              placeholder="e.g. Data Structures & Algorithms"
              value={answers.subject}
              onChange={(value) => update('subject', value)}
              onEnter={() => canContinue && next()}
              hasAutoFocus
              isRequired
            />
          )}

          {step === 1 && (
            <SelectableCardGroup
              label="Your goal"
              value={answers.goal}
              onChange={(value) => update('goal', value as Goal)}
            >
              {GOAL_OPTIONS.map((option) => (
                <SelectableCard key={option.value} value={option.value} label={option.label}>
                  {/* `label` is only the accessible name; show the title too. */}
                  <VStack gap={1}>
                    <Text type="label">{option.label}</Text>
                    <Text type="supporting" color="secondary">
                      {option.description}
                    </Text>
                  </VStack>
                </SelectableCard>
              ))}
            </SelectableCardGroup>
          )}

          {step === 2 && (
            <SelectableCardGroup
              label="Your level"
              orientation="vertical"
              value={answers.level}
              onChange={(value) => update('level', value as Level)}
            >
              {LEVEL_OPTIONS.map((option) => (
                <SelectableCard key={option.value} value={option.value} label={option.label}>
                  {/* `label` is only the accessible name; show the title too. */}
                  <VStack gap={1}>
                    <Text type="label">{option.label}</Text>
                    <Text type="supporting" color="secondary">
                      {option.description}
                    </Text>
                  </VStack>
                </SelectableCard>
              ))}
            </SelectableCardGroup>
          )}

          {step === 3 && (
            <VStack gap={5}>
              <VStack gap={3}>
                <Text type="label">Minutes per day</Text>
                <SegmentedControl
                  label="Minutes per day"
                  layout="fill"
                  value={String(answers.minutesPerDay)}
                  onChange={(value) => update('minutesPerDay', Number(value) as MinutesPerDay)}
                >
                  {MINUTES_PER_DAY.map((minutes) => (
                    <SegmentedControlItem
                      key={minutes}
                      value={String(minutes)}
                      label={`${minutes} min`}
                    />
                  ))}
                </SegmentedControl>
                <Text type="supporting" color="secondary">
                  {MINUTES_LABELS[answers.minutesPerDay]} · daily goal{' '}
                  {SUGGESTED_DAILY_GOAL[answers.minutesPerDay]} XP
                </Text>
              </VStack>
              <DateInput
                label="Target date"
                description="Optional. An exam or interview date. A close date gives a shorter roadmap."
                value={answers.targetDate}
                onChange={(value) => update('targetDate', value)}
                min={minDate}
                max={maxDate}
                hasClear
                isOptional
              />
            </VStack>
          )}

          {step === 4 && (
            <VStack gap={4}>
              <Heading level={3}>{subject}</Heading>
              <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-secondary">Goal</dt>
                <dd className="text-primary">
                  {GOAL_OPTIONS.find((o) => o.value === answers.goal)?.label}
                </dd>
                <dt className="text-secondary">Level</dt>
                <dd className="text-primary">
                  {LEVEL_OPTIONS.find((o) => o.value === answers.level)?.label}
                </dd>
                <dt className="text-secondary">Daily time</dt>
                <dd className="text-primary">{MINUTES_LABELS[answers.minutesPerDay]}</dd>
                {answers.targetDate ? (
                  <>
                    <dt className="text-secondary">Target date</dt>
                    <dd className="text-primary">{answers.targetDate}</dd>
                  </>
                ) : null}
              </dl>
              <TextArea
                label="Anything to focus on?"
                description="Optional. For example: “Focus on graphs and dynamic programming.”"
                value={answers.notes}
                onChange={(value) => update('notes', value)}
                maxLength={FIELD_LIMITS.pathNotes}
                rows={3}
                isOptional
              />
              <Text type="supporting" color="secondary">
                Your daily goal will be set to {SUGGESTED_DAILY_GOAL[answers.minutesPerDay]} XP. You
                can change it in settings.
              </Text>
            </VStack>
          )}
        </VStack>
      </Card>

      <HStack gap={3}>
        {step > 0 && (
          <Button label="Back" variant="secondary" onClick={back} isDisabled={submitting} />
        )}
        <Button
          label={step === STEPS.length - 1 ? 'Create my plan' : 'Continue'}
          variant="primary"
          isDisabled={!canContinue}
          isLoading={submitting}
          onClick={next}
        />
      </HStack>
    </VStack>
  );
}
