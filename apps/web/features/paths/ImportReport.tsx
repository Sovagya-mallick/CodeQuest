'use client';

import type { FixPromptResponse, ImportIssue, ImportResponse } from '@codequest/shared';
import { useEffect, useState } from 'react';
import { Pip } from '@/components/pip/Pip';
import { Banner, Button, Heading, HStack, Text, VStack } from '@/components/ui';
import { describeError } from '@/features/auth/form-errors';
import { api } from '@/lib/api';
import { CopyBox } from './CopyButton';

function IssueList({ issues, total }: { issues: ImportIssue[]; total: number }) {
  return (
    <VStack gap={2}>
      <div className="max-h-80 overflow-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-surface text-secondary">
            <tr>
              <th className="w-16 px-3 py-2 font-medium">Row</th>
              <th className="px-3 py-2 font-medium">Problem</th>
            </tr>
          </thead>
          <tbody>
            {issues.map((issue, i) => (
              <tr key={i} className="border-t border-border align-top">
                <td className="px-3 py-2 text-secondary tabular-nums">{issue.row ?? '–'}</td>
                <td className="px-3 py-2 text-primary">{issue.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total > issues.length ? (
        <Text type="supporting" color="secondary">
          Showing the first {issues.length} of {total}.
        </Text>
      ) : null}
    </VStack>
  );
}

/** Upload result with errors: every problem, plus the fix-it prompt (LLD section 4.4). */
export function ImportErrors({ result, onRetry }: { result: ImportResponse; onRetry: () => void }) {
  const [fix, setFix] = useState<string | null>(null);
  const [fixError, setFixError] = useState<string | null>(null);
  const errors = result.issues.filter((i) => i.level === 'error');

  useEffect(() => {
    let active = true;
    api<FixPromptResponse>(`/imports/${result.id}/fix-prompt`)
      .then((r) => active && setFix(r.prompt))
      .catch((e: unknown) => active && setFixError(describeError(e).form));
    return () => {
      active = false;
    };
  }, [result.id]);

  const fileLevel = errors.some((e) => e.code === 'HEADER_NOT_FOUND' || e.code === 'EMPTY_FILE');

  return (
    <VStack gap={5}>
      <Pip
        mood="encourage"
        message={
          fileLevel
            ? "Hmm, I couldn't find the roadmap in that. Let's try again!"
            : "Almost there! The AI made a few mistakes. Let's get them fixed."
        }
      />
      <Banner
        status="error"
        title={`We found ${result.errorCount} ${result.errorCount === 1 ? 'problem' : 'problems'} in ${result.fileName}`}
        description="Nothing was saved. Fix them and upload the file again."
      />
      <IssueList issues={errors} total={result.errorCount} />

      <VStack gap={3}>
        <Heading level={3}>Fix it with the AI</Heading>
        <Text type="body" color="secondary">
          Paste this into the same AI chat. It will send back a corrected file.
        </Text>
        {fix ? (
          <CopyBox text={fix} label="Fix-it prompt" buttonLabel="Copy fix-it prompt" />
        ) : fixError ? (
          <Banner status="warning" title={fixError} />
        ) : (
          <Text type="supporting" color="secondary">
            Preparing the prompt…
          </Text>
        )}
      </VStack>

      <HStack gap={3}>
        <Button label="Upload the corrected file" variant="primary" onClick={onRetry} />
      </HStack>
    </VStack>
  );
}

const TYPE_LABELS = {
  note: 'notes',
  mcq: 'multiple choice',
  true_false: 'true / false',
  fill_blank: 'fill in the blank',
  flashcard: 'flashcards',
} as const;

/** Upload result without errors: what the path will contain (LLD section 5.4). */
export function ImportPreviewPanel({
  result,
  onConfirm,
  onDiscard,
}: {
  result: ImportResponse;
  onConfirm: () => Promise<void>;
  onDiscard: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<'confirm' | 'discard' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const preview = result.preview!;
  const { counts } = preview;
  const warnings = result.issues.filter((i) => i.level === 'warning');

  const run = async (kind: 'confirm' | 'discard') => {
    setBusy(kind);
    setError(null);
    try {
      await (kind === 'confirm' ? onConfirm() : onDiscard());
    } catch (e) {
      setError(describeError(e).form ?? 'Something went wrong. Please try again.');
      setBusy(null);
    }
  };

  return (
    <VStack gap={5}>
      <Pip mood="happy" message="This looks great! Check it over, then I'll build your path." />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Topics', counts.topics],
          ['Lessons', counts.sections],
          ['Questions', counts.questions],
          ['Days at your pace', preview.estimatedDays],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-border bg-surface p-3">
            <div className="text-2xl font-semibold text-primary tabular-nums">{value}</div>
            <div className="text-sm text-secondary">{label}</div>
          </div>
        ))}
      </div>
      <Text type="supporting" color="secondary">
        {(Object.keys(TYPE_LABELS) as Array<keyof typeof TYPE_LABELS>)
          .filter((t) => counts.byType[t] > 0)
          .map((t) => `${counts.byType[t]} ${TYPE_LABELS[t]}`)
          .join(' · ')}
      </Text>

      <VStack gap={2}>
        <Heading level={3}>Roadmap</Heading>
        <div className="rounded-lg border border-border">
          {preview.topics.map((topic) => (
            <details key={topic.no} className="border-b border-border last:border-b-0">
              <summary className="cursor-pointer px-4 py-3 text-primary">
                <span className="font-medium">
                  {topic.no}. {topic.title}
                </span>
                <span className="text-sm text-secondary">
                  {' '}
                  · {topic.subtopics.reduce((n, s) => n + s.sections.length, 0)} lessons
                </span>
              </summary>
              <div className="px-4 pb-3">
                {topic.subtopics.map((sub) => (
                  <div key={sub.no} className="mt-2">
                    <div className="text-sm font-medium text-primary">{sub.title}</div>
                    <ul className="mt-1 list-disc pl-5 text-sm text-secondary">
                      {sub.sections.map((section) => (
                        <li key={section.no}>
                          {section.title} <span className="tabular-nums">({section.items})</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      </VStack>

      {preview.sample.length > 0 && (
        <VStack gap={2}>
          <Heading level={3}>A few questions from your path</Heading>
          <ul className="flex flex-col gap-2">
            {preview.sample.map((q, i) => (
              <li key={i} className="rounded-lg border border-border bg-surface p-3 text-sm">
                <div className="text-primary">{q.question}</div>
                {q.options ? (
                  <ol className="mt-1 list-[upper-alpha] pl-5 text-secondary">
                    {q.options.map((o, oi) => (
                      <li key={oi}>{o}</li>
                    ))}
                  </ol>
                ) : null}
                <div className="mt-1 text-secondary">
                  Answer: <span className="text-primary">{q.answer}</span>
                </div>
              </li>
            ))}
          </ul>
        </VStack>
      )}

      {warnings.length > 0 && (
        <details className="rounded-lg border border-border">
          <summary className="cursor-pointer px-4 py-3 text-primary">
            {result.warningCount} {result.warningCount === 1 ? 'note' : 'notes'} about the file
            (nothing blocking)
          </summary>
          <div className="px-4 pb-4">
            <IssueList issues={warnings} total={result.warningCount} />
          </div>
        </details>
      )}

      {error ? <Banner status="error" title={error} /> : null}
      <HStack gap={3} wrap="wrap">
        <Button
          label="Build my path"
          variant="primary"
          isLoading={busy === 'confirm'}
          isDisabled={busy !== null}
          onClick={() => void run('confirm')}
        />
        <Button
          label="Upload a different file"
          variant="secondary"
          isLoading={busy === 'discard'}
          isDisabled={busy !== null}
          onClick={() => void run('discard')}
        />
      </HStack>
    </VStack>
  );
}
