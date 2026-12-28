'use client';

// Pip the fox (LLD section 13.5). An emoji with CSS mood animations stands in
// for the Lottie animations until they are drawn; the API stays the same.
import {
  pickPipLine,
  PIP_MOMENT_MOOD,
  type PipMoment,
  type PipMood,
  type PipVars,
} from '@codequest/shared';
import { useState } from 'react';

const SIZES = { sm: 'size-10 text-2xl', md: 'size-16 text-4xl', lg: 'size-24 text-6xl' } as const;

const MOOD_CLASS: Record<PipMood, string> = {
  idle: 'motion-safe:animate-pip-idle',
  happy: 'motion-safe:animate-pip-happy',
  cheer: 'motion-safe:animate-pip-cheer',
  encourage: 'motion-safe:animate-pip-encourage',
  worried: 'motion-safe:animate-pip-worried',
  sleep: 'motion-safe:animate-pip-sleep',
  wave: 'motion-safe:animate-pip-wave',
};

/** A small mark beside Pip for moods the emoji can't show. */
const MOOD_BADGE: Partial<Record<PipMood, string>> = {
  cheer: '🎉',
  sleep: '💤',
  worried: '❗',
  encourage: '💪',
};

export function Pip({
  size = 'md',
  message,
  mood = 'idle',
}: {
  size?: keyof typeof SIZES;
  message?: string;
  mood?: PipMood;
}) {
  const badge = MOOD_BADGE[mood];
  return (
    <div className="flex items-center gap-3">
      <div
        aria-hidden
        className={`${SIZES[size]} relative flex shrink-0 origin-bottom items-center justify-center rounded-full bg-orange-subtle ${MOOD_CLASS[mood]}`}
      >
        🦊
        {badge ? (
          <span className="absolute -top-1 -right-1 text-base leading-none">{badge}</span>
        ) : null}
      </div>
      {message ? (
        <p
          aria-live="polite"
          className="relative rounded-lg border border-border bg-surface px-3 py-2 text-sm text-primary"
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Pip saying a scripted line for a moment, with the matching mood. The line is
 * picked once per mount, so it doesn't change while the screen is open.
 */
export function PipSays({
  moment,
  vars,
  size,
}: {
  moment: PipMoment;
  vars?: PipVars;
  size?: keyof typeof SIZES;
}) {
  const [line] = useState(() => pickPipLine(moment, vars));
  return <Pip size={size} mood={PIP_MOMENT_MOOD[moment]} message={line} />;
}
