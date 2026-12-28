'use client';

import type { CardView } from '@codequest/shared';
import { TextInput } from '@/components/ui';

/** What the learner has picked or typed for the current card. */
export type Draft = { answer: string | null; flipped: boolean };
export const emptyDraft: Draft = { answer: null, flipped: false };

const OPTION_BASE =
  'flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-base transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default';
const optionLook = (selected: boolean) =>
  selected
    ? 'border-blue-ring bg-blue-subtle text-text-blue'
    : 'border-border bg-surface text-primary hover:bg-muted';

const Kbd = ({ children }: { children: React.ReactNode }) => (
  <kbd
    aria-hidden
    className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border text-xs text-secondary"
  >
    {children}
  </kbd>
);

/** "Let's try that again" above a retried question. */
function RetryNote({ card }: { card: CardView }) {
  if (card.mode !== 'question' || !card.retry) return null;
  return <p className="text-sm font-semibold text-text-orange">↻ Let’s try that one again</p>;
}

const Prompt = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-xl leading-snug font-semibold whitespace-pre-wrap text-primary sm:text-2xl">
    {children}
  </h2>
);

export function CardRenderer({
  card,
  draft,
  onDraft,
  locked,
  onSubmit,
}: {
  card: CardView;
  draft: Draft;
  onDraft: (d: Draft) => void;
  /** True while the answer is being checked or feedback is showing. */
  locked: boolean;
  /** Enter in the fill-blank input. */
  onSubmit: () => void;
}) {
  if (card.mode === 'learn') {
    return (
      <section className="flex flex-col gap-4">
        <p className="text-sm font-semibold tracking-wide text-text-blue uppercase">New idea</p>
        <Prompt>{card.title}</Prompt>
        <p className="rounded-xl border border-border bg-surface p-5 text-base leading-relaxed whitespace-pre-wrap text-primary">
          {card.body}
        </p>
      </section>
    );
  }

  switch (card.type) {
    case 'mcq':
      return (
        <section className="flex flex-col gap-5">
          <RetryNote card={card} />
          <Prompt>{card.question}</Prompt>
          <div role="radiogroup" aria-label="Answers" className="flex flex-col gap-3">
            {card.options.map((option, i) => {
              const letter = String.fromCharCode(65 + i);
              const selected = draft.answer === letter;
              return (
                <button
                  key={letter}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={locked}
                  onClick={() => onDraft({ ...draft, answer: letter })}
                  className={`${OPTION_BASE} ${optionLook(selected)}`}
                >
                  <Kbd>{i + 1}</Kbd>
                  <span className="whitespace-pre-wrap">{option}</span>
                </button>
              );
            })}
          </div>
        </section>
      );
    case 'true_false':
      return (
        <section className="flex flex-col gap-5">
          <RetryNote card={card} />
          <p className="text-sm font-semibold tracking-wide text-secondary uppercase">
            True or false?
          </p>
          <Prompt>{card.question}</Prompt>
          <div role="radiogroup" aria-label="True or false" className="grid grid-cols-2 gap-3">
            {(['TRUE', 'FALSE'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={draft.answer === value}
                disabled={locked}
                onClick={() => onDraft({ ...draft, answer: value })}
                className={`${OPTION_BASE} justify-center py-6 text-lg font-semibold ${optionLook(draft.answer === value)}`}
              >
                <Kbd>{value[0]}</Kbd>
                {value === 'TRUE' ? 'True' : 'False'}
              </button>
            ))}
          </div>
        </section>
      );
    case 'fill_blank':
      return (
        <section className="flex flex-col gap-5">
          <RetryNote card={card} />
          <p className="text-sm font-semibold tracking-wide text-secondary uppercase">
            Fill in the blank
          </p>
          <Prompt>{card.question.replace(/_{2,}/g, '_____')}</Prompt>
          <TextInput
            label="Your answer"
            value={draft.answer ?? ''}
            onChange={(value) => onDraft({ ...draft, answer: value })}
            onEnter={onSubmit}
            isDisabled={locked}
            hasAutoFocus
            autoComplete="off"
            autoCapitalize="off"
            hasAutoCorrect={false}
            hasSpellCheck={false}
            enterKeyHint="done"
            size="lg"
          />
        </section>
      );
    case 'flashcard':
      return (
        <section className="flex flex-col gap-5">
          <RetryNote card={card} />
          <p className="text-sm font-semibold tracking-wide text-secondary uppercase">Flashcard</p>
          <button
            type="button"
            onClick={() => onDraft({ ...draft, flipped: !draft.flipped })}
            disabled={locked}
            aria-label={draft.flipped ? 'Show the question' : 'Show the answer'}
            className="flex min-h-56 flex-col items-center justify-center gap-4 rounded-2xl border-2 border-border bg-surface p-6 text-center shadow-[0_4px_0_var(--color-shadow)] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="text-xl leading-snug font-semibold whitespace-pre-wrap text-primary">
              {card.front}
            </span>
            {draft.flipped ? (
              <span className="w-full border-t border-border pt-4 text-lg whitespace-pre-wrap text-text-blue">
                {card.back}
              </span>
            ) : (
              <span className="text-sm text-secondary">Tap or press Space to flip</span>
            )}
          </button>
        </section>
      );
  }
}
