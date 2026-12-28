'use client';

import type { AnswerResult, CardView, CompletionResult, SessionState } from '@codequest/shared';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertDialog, Banner, Button, ProgressBar, VStack } from '@/components/ui';
import { FullPageSpinner } from '@/features/auth/AuthShell';
import { ApiError, api } from '@/lib/api';
import { track } from '@/lib/analytics';
import { CardRenderer, type Draft, emptyDraft } from './cards';
import { CompletionScreen } from './CompletionScreen';
import { FeedbackSheet } from './FeedbackSheet';
import { startSession } from './start';

type Phase =
  | { kind: 'loading' }
  | { kind: 'answering' }
  | { kind: 'feedback'; feedback: AnswerResult }
  | { kind: 'completing' }
  | { kind: 'done'; result: CompletionResult }
  | { kind: 'ended'; message: string };

interface Progress {
  card: CardView | null;
  step: number;
  totalSteps: number;
}

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

/**
 * The full-screen lesson player (LLD section 13.4). The server holds the plan
 * and grades answers; this component only keeps UI state, so a reload resumes
 * from GET /sessions/{id}.
 */
export function LessonPlayer({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [session, setSession] = useState<SessionState | null>(null);
  const [progress, setProgress] = useState<Progress>({ card: null, step: 0, totalSteps: 1 });
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const shownAt = useRef(0);

  const backToPath = useCallback(
    () => router.push(session ? `/learn/${session.pathId}` : '/learn'),
    [router, session],
  );

  const complete = useCallback(async () => {
    setPhase({ kind: 'completing' });
    setError(null);
    try {
      const result = await api<CompletionResult>(`/sessions/${sessionId}/complete`, {
        method: 'POST',
      });
      track('lesson_completed', { kind: result.kind, score: result.score, passed: result.passed });
      if (result.streak?.extended) track('streak_extended', { streak: result.streak.current });
      setPhase({ kind: 'done', result });
    } catch (e) {
      setError(
        errorMessage(e, 'Could not finish the lesson. Check your connection and try again.'),
      );
    }
  }, [sessionId]);

  const showCard = useCallback((p: Progress) => {
    setProgress(p);
    setDraft(emptyDraft);
    shownAt.current = Date.now();
  }, []);

  // Load (or resume) the session.
  useEffect(() => {
    let active = true;
    api<SessionState>(`/sessions/${sessionId}`)
      .then((s) => {
        if (!active) return;
        setSession(s);
        if (s.status === 'completed' && s.result)
          return setPhase({ kind: 'done', result: s.result });
        if (s.status === 'abandoned') {
          return setPhase({
            kind: 'ended',
            message: 'This lesson was closed. Start it again from your path.',
          });
        }
        showCard({ card: s.current, step: s.step, totalSteps: s.totalSteps });
        if (s.current) setPhase({ kind: 'answering' });
        else void complete();
      })
      .catch((e: unknown) => {
        if (!active) return;
        setPhase({
          kind: 'ended',
          message:
            e instanceof ApiError && e.status === 404
              ? 'This lesson does not exist, or it is not yours.'
              : errorMessage(e, 'Could not load the lesson.'),
        });
      });
    return () => {
      active = false;
    };
  }, [sessionId, showCard, complete]);

  const card = progress.card;
  const canSubmit =
    phase.kind === 'answering' &&
    !busy &&
    card !== null &&
    (card.mode === 'learn' ||
      (card.type === 'flashcard' ? draft.flipped : (draft.answer ?? '').trim() !== ''));

  /** Sends the answer for the current card. Flashcards pass their self-rating. */
  const submit = useCallback(
    async (selfRating?: 'knew' | 'didnt_know') => {
      if (!card || busy) return;
      setBusy(true);
      setError(null);
      try {
        const res = await api<AnswerResult>(`/sessions/${sessionId}/answers`, {
          method: 'POST',
          body: {
            step: progress.step,
            answer: card.mode === 'question' && card.type !== 'flashcard' ? draft.answer : null,
            selfRating: selfRating ?? null,
            timeMs: Math.min(Date.now() - shownAt.current, 86_400_000),
          },
        });
        const next = { card: res.next, step: res.step, totalSteps: res.totalSteps };
        // Notes and flashcards you knew need no feedback sheet.
        if (res.result === 'seen' || res.result === 'knew') {
          showCard(next);
          if (!res.next) void complete();
        } else {
          setProgress((p) => ({ ...p, totalSteps: res.totalSteps }));
          setPhase({ kind: 'feedback', feedback: res });
        }
      } catch (e) {
        if (
          e instanceof ApiError &&
          (e.code === 'SESSION_EXPIRED' || e.code === 'SESSION_NOT_ACTIVE')
        ) {
          setPhase({ kind: 'ended', message: e.message });
        } else {
          setError(
            errorMessage(e, 'Could not check your answer. Check your connection and try again.'),
          );
        }
      } finally {
        setBusy(false);
      }
    },
    [card, busy, sessionId, progress.step, draft.answer, showCard, complete],
  );

  const continueAfterFeedback = useCallback(() => {
    if (phase.kind !== 'feedback') return;
    const { feedback } = phase;
    showCard({ card: feedback.next, step: feedback.step, totalSteps: feedback.totalSteps });
    if (feedback.next) setPhase({ kind: 'answering' });
    else void complete();
  }, [phase, showCard, complete]);

  // Keyboard: 1–4 pick an option, T/F, Space flips, Enter checks or continues.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmQuit || e.metaKey || e.ctrlKey || e.altKey) return;
      const inField =
        e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (phase.kind === 'feedback') {
        if (e.key === 'Enter') {
          e.preventDefault();
          continueAfterFeedback();
        }
        return;
      }
      if (phase.kind !== 'answering' || !card || inField) return;
      if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) return; // the button handles it
      if (card.mode === 'learn') {
        if (e.key === 'Enter') void submit();
        return;
      }
      if (card.type === 'mcq' && /^[1-4]$/.test(e.key)) {
        const i = Number(e.key) - 1;
        if (i < card.options.length)
          setDraft((d) => ({ ...d, answer: String.fromCharCode(65 + i) }));
      } else if (card.type === 'true_false' && /^[tf]$/i.test(e.key)) {
        setDraft((d) => ({ ...d, answer: e.key.toLowerCase() === 't' ? 'TRUE' : 'FALSE' }));
      } else if (card.type === 'flashcard' && e.key === ' ') {
        e.preventDefault();
        setDraft((d) => ({ ...d, flipped: !d.flipped }));
      } else if (e.key === 'Enter' && canSubmit && card.type !== 'flashcard') {
        void submit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, card, canSubmit, submit, continueAfterFeedback, confirmQuit]);

  const quit = async () => {
    try {
      await api(`/sessions/${sessionId}/abandon`, { method: 'POST' });
    } catch {
      // Leaving matters more than the abandon call; an unfinished session expires anyway.
    }
    backToPath();
  };

  const retry = async () => {
    if (!session) return;
    setRetrying(true);
    try {
      const next = await startSession(
        session.sectionId ? { sectionId: session.sectionId } : { topicId: session.topicId! },
      );
      router.replace(`/lesson/${next.id}`);
    } catch (e) {
      setError(errorMessage(e, 'Could not start the lesson again.'));
      setRetrying(false);
    }
  };

  if (phase.kind === 'loading') return <FullPageSpinner label="Loading the lesson…" />;
  if (phase.kind === 'ended') {
    return (
      <VStack gap={4}>
        <Banner status="warning" title={phase.message} />
        <Button label="Back to my path" variant="primary" onClick={backToPath} />
      </VStack>
    );
  }
  if (phase.kind === 'done') {
    return (
      <VStack gap={4}>
        {error ? <Banner status="error" title={error} /> : null}
        <CompletionScreen
          result={phase.result}
          onContinue={backToPath}
          onRetry={() => void retry()}
          isRetrying={retrying}
        />
      </VStack>
    );
  }

  const percent = Math.round((100 * progress.step) / Math.max(progress.totalSteps, 1));
  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col gap-8 pb-40">
      <div className="flex items-center gap-3 pt-4">
        <Button label="Close lesson" variant="ghost" onClick={() => setConfirmQuit(true)}>
          ✕
        </Button>
        <div className="flex-1">
          <ProgressBar label="Lesson progress" isLabelHidden value={percent} max={100} />
        </div>
      </div>
      {session ? <p className="-mt-4 text-sm text-secondary">{session.title}</p> : null}

      {error ? <Banner status="error" title={error} /> : null}

      {phase.kind === 'completing' ? (
        error ? (
          <Button label="Try again" variant="primary" onClick={() => void complete()} />
        ) : (
          <FullPageSpinner label="Adding up your score…" />
        )
      ) : card ? (
        <CardRenderer
          key={progress.step}
          card={card}
          draft={draft}
          onDraft={setDraft}
          locked={phase.kind !== 'answering' || busy}
          onSubmit={() => canSubmit && void submit()}
        />
      ) : null}

      {phase.kind === 'answering' && card ? (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-body px-4 py-5">
          <div className="mx-auto flex max-w-2xl justify-end gap-3">
            {card.mode === 'question' && card.type === 'flashcard' ? (
              draft.flipped ? (
                <>
                  <Button
                    label="I didn’t know"
                    variant="secondary"
                    size="lg"
                    isDisabled={busy}
                    onClick={() => void submit('didnt_know')}
                  />
                  <Button
                    label="I knew it"
                    variant="primary"
                    size="lg"
                    isLoading={busy}
                    onClick={() => void submit('knew')}
                  />
                </>
              ) : (
                <Button
                  label="Flip card"
                  variant="primary"
                  size="lg"
                  onClick={() => setDraft((d) => ({ ...d, flipped: true }))}
                />
              )
            ) : (
              <Button
                label={card.mode === 'learn' ? 'Got it' : 'Check'}
                variant="primary"
                size="lg"
                isDisabled={!canSubmit}
                isLoading={busy}
                onClick={() => void submit()}
              />
            )}
          </div>
        </div>
      ) : null}

      {phase.kind === 'feedback' ? (
        <FeedbackSheet feedback={phase.feedback} onContinue={continueAfterFeedback} />
      ) : null}

      <AlertDialog
        isOpen={confirmQuit}
        onOpenChange={setConfirmQuit}
        title="Quit this lesson?"
        description="Your answers in this lesson will be lost. You can start it again from your path."
        actionLabel="Quit lesson"
        cancelLabel="Keep learning"
        onAction={() => void quit()}
      />
    </div>
  );
}
