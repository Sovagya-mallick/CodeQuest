'use client';

import type { AnswerResult } from '@codequest/shared';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui';

/** The green or red sheet after an answer: colour plus an icon and words, never colour alone. */
export function FeedbackSheet({
  feedback,
  onContinue,
}: {
  feedback: AnswerResult;
  onContinue: () => void;
}) {
  const { result, correctAnswer, explanation, retryAdded } = feedback;
  const continueRef = useRef<HTMLButtonElement>(null);
  // Move focus to Continue so keyboard and screen-reader users land on it.
  useEffect(() => continueRef.current?.focus(), []);
  const good = result === 'correct' || result === 'almost' || result === 'knew';
  const heading =
    result === 'correct'
      ? 'Correct!'
      : result === 'almost'
        ? 'Almost!'
        : result === 'knew'
          ? 'Nice!'
          : result === 'didnt_know'
            ? 'No worries'
            : 'Not quite';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-x-0 bottom-0 z-20 border-t-2 px-4 py-5 ${
        good
          ? 'border-green-ring bg-green-subtle text-text-green'
          : 'border-red-ring bg-red-subtle text-text-red'
      }`}
    >
      <div className="mx-auto flex max-w-2xl flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex gap-3">
          <span
            aria-hidden
            className={`flex size-10 shrink-0 items-center justify-center rounded-full text-xl font-bold text-on-dark ${
              good ? 'bg-green-vivid' : 'bg-red-vivid'
            }`}
          >
            {good ? '✓' : '✗'}
          </span>
          <div className="flex flex-col gap-1">
            <p className="text-lg font-bold">{heading}</p>
            {result === 'almost' && correctAnswer ? (
              <p className="text-sm">Correct spelling: {correctAnswer}</p>
            ) : null}
            {result === 'wrong' && correctAnswer ? (
              <p className="text-sm whitespace-pre-wrap">Correct answer: {correctAnswer}</p>
            ) : null}
            {explanation && result !== 'knew' && result !== 'didnt_know' ? (
              <p className="text-sm whitespace-pre-wrap text-primary">{explanation}</p>
            ) : null}
            {retryAdded ? (
              <p className="text-sm text-primary">
                It comes back once more at the end of the lesson.
              </p>
            ) : null}
          </div>
        </div>
        <Button
          ref={continueRef}
          label="Continue"
          variant="primary"
          size="lg"
          onClick={onContinue}
        />
      </div>
    </div>
  );
}
