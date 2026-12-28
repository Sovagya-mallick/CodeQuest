'use client';

import type { CompletionResult, PipMoment } from '@codequest/shared';
import { PipSays } from '@/components/pip/Pip';
import { useAuth } from '@/features/auth/AuthProvider';
import { Button, HStack, ProgressBar, VStack } from '@/components/ui';

/** Which of Pip's moments this result is. */
function pipMoment(r: CompletionResult): PipMoment {
  if (r.pathCompleted) return 'pathComplete';
  if (r.kind === 'checkpoint') return r.passed ? 'checkpointPassed' : 'checkpointFailed';
  if (!r.passed) return 'lessonFailed';
  if (r.score === 100) return 'perfect';
  if (r.firstCompletion) return 'lessonComplete';
  return r.crownGained ? 'crown' : 'replay';
}

const Stat = ({ label, value, tone }: { label: string; value: string; tone: string }) => (
  <div
    className={`flex min-w-28 flex-1 flex-col items-center gap-1 rounded-xl border-2 px-4 py-3 ${tone}`}
  >
    <span className="text-xs font-semibold tracking-wide uppercase">{label}</span>
    <span className="text-2xl font-bold">{value}</span>
  </div>
);

export function CompletionScreen({
  result,
  onContinue,
  onRetry,
  isRetrying,
}: {
  result: CompletionResult;
  onContinue: () => void;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  const { user } = useAuth();
  const unlockedLesson = result.unlocked.some((u) => u.type === 'section');
  const unlockedCheckpoint = result.unlocked.some((u) => u.type === 'checkpoint');
  return (
    <VStack gap={6}>
      <div className="flex flex-col items-center gap-4 pt-8 text-center">
        <div className="text-6xl" aria-hidden>
          {result.pathCompleted ? '🎓' : result.passed ? '🎉' : '💪'}
        </div>
        <h1 className="text-3xl font-bold text-primary">
          {result.kind === 'checkpoint'
            ? result.passed
              ? 'Checkpoint passed'
              : 'Checkpoint not passed yet'
            : result.passed
              ? 'Lesson complete'
              : 'Lesson not passed yet'}
        </h1>
      </div>

      <PipSays
        size="lg"
        moment={pipMoment(result)}
        vars={{ name: user?.name.split(' ')[0], xp: result.xp?.total ?? 0 }}
      />

      <div className="flex flex-wrap gap-3">
        <Stat
          label="Score"
          value={`${result.score}%`}
          tone={
            result.passed
              ? 'border-green-ring bg-green-subtle text-text-green'
              : 'border-orange-ring bg-orange-subtle text-text-orange'
          }
        />
        <Stat
          label="Right first try"
          value={`${result.correct}/${result.graded}`}
          tone="border-blue-ring bg-blue-subtle text-text-blue"
        />
        {result.crowns !== null ? (
          <Stat
            label={result.crownGained ? 'New crown!' : 'Crowns'}
            value={`👑 ${result.crowns}/3`}
            tone="border-yellow-ring bg-yellow-subtle text-text-yellow"
          />
        ) : null}
      </div>

      <Rewards result={result} />

      {unlockedLesson || unlockedCheckpoint ? (
        <p className="rounded-xl border border-border bg-surface px-4 py-3 text-base text-primary">
          🔓{' '}
          {unlockedCheckpoint
            ? 'The unit checkpoint is unlocked.'
            : 'Your next lesson is unlocked.'}
        </p>
      ) : null}
      {result.passed &&
      result.kind === 'lesson' &&
      !result.firstCompletion &&
      !result.crownGained &&
      (result.crowns ?? 0) < 3 ? (
        <p className="text-sm text-secondary">
          Replay on another day with 90% or more to earn the next crown.
        </p>
      ) : null}

      <HStack gap={3} wrap="wrap">
        <Button label="Continue" variant="primary" size="lg" onClick={onContinue} />
        {!result.passed ? (
          <Button
            label="Try again"
            variant="secondary"
            size="lg"
            isLoading={isRetrying}
            onClick={onRetry}
          />
        ) : null}
      </HStack>
    </VStack>
  );
}

/** XP breakdown, streak and daily goal. Results stored before step 7 have none. */
function Rewards({ result }: { result: CompletionResult }) {
  const { xp, streak, dailyGoal } = result as Partial<CompletionResult>;
  if (!xp || !streak || !dailyGoal) return null;
  const goalPct = Math.min(100, Math.round((100 * dailyGoal.xp) / Math.max(dailyGoal.goal, 1)));
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-col gap-1">
        <p className="text-lg font-bold text-primary">⚡ +{xp.total} XP</p>
        <ul className="flex flex-col gap-0.5 text-sm text-secondary">
          {xp.breakdown.map((line) => (
            <li key={line.label} className="flex justify-between gap-4">
              <span>{line.label}</span>
              <span className="tabular-nums">+{line.amount}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-base text-primary">
        🔥{' '}
        {streak.extended
          ? streak.current === 1
            ? 'Day 1 of a new streak!'
            : `${streak.current}-day streak! Keep it going tomorrow.`
          : `${streak.current}-day streak · today already counts`}
      </p>
      <div className="flex flex-col gap-1">
        <p className="text-sm text-primary">
          {dailyGoal.metNow
            ? '🎯 Daily goal reached!'
            : `🎯 Daily goal: ${dailyGoal.xp}/${dailyGoal.goal} XP`}
        </p>
        <ProgressBar label="Daily goal" isLabelHidden value={goalPct} max={100} />
      </div>
    </div>
  );
}
