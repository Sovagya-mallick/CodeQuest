'use client';

import type { PathPromptResponse } from '@codequest/shared';
import { useEffect, useRef, useState } from 'react';
import { Pip } from '@/components/pip/Pip';
import {
  Banner,
  Button,
  Card,
  Heading,
  HStack,
  Link,
  Step,
  Stepper,
  Text,
  VStack,
} from '@/components/ui';
import { FullPageSpinner } from '@/features/auth/AuthShell';
import { ApiError, api } from '@/lib/api';
import { AI_TOOLS } from './ai-tools';

const SETUP_STEPS = ['Copy the prompt', 'Upload the CSV', 'Check and confirm'] as const;

type Load =
  | { kind: 'loading' }
  | { kind: 'ready'; data: PathPromptResponse }
  | { kind: 'error'; message: string; notFound: boolean };

/** Copies text; falls back to selecting it when the Clipboard API is unavailable. */
async function copyText(text: string, fallbackEl: HTMLElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (fallbackEl) {
      const range = document.createRange();
      range.selectNodeContents(fallbackEl);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    return false;
  }
}

/** Path setup, step 1: the AI prompt (LLD section 13.1, `/paths/[id]/setup`). */
export function PathSetup({ pathId }: { pathId: string }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [copied, setCopied] = useState<'idle' | 'copied' | 'manual'>('idle');
  const promptRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    let active = true;
    api<PathPromptResponse>(`/paths/${pathId}/prompt`)
      .then((data) => active && setLoad({ kind: 'ready', data }))
      .catch((error: unknown) => {
        if (!active) return;
        const notFound = error instanceof ApiError && error.status === 404;
        setLoad({
          kind: 'error',
          notFound,
          message: notFound
            ? 'This learning path does not exist, or it is not yours.'
            : error instanceof ApiError
              ? error.message
              : 'Could not load the prompt.',
        });
      });
    return () => {
      active = false;
    };
  }, [pathId]);

  if (load.kind === 'loading') return <FullPageSpinner label="Preparing your prompt…" />;
  if (load.kind === 'error') {
    return (
      <VStack gap={4}>
        <Banner status="error" title={load.message} />
        <HStack gap={3}>
          <Button label="Back to home" variant="secondary" href="/learn" />
          {!load.notFound && (
            <Button label="Try again" variant="primary" onClick={() => location.reload()} />
          )}
        </HStack>
      </VStack>
    );
  }

  const { prompt, path } = load.data;

  async function copy(openUrl?: string) {
    // Start copying while this page still has focus (browsers refuse clipboard
    // writes from an unfocused page), then open the tab within the same click.
    const copying = copyText(prompt, promptRef.current);
    if (openUrl) window.open(openUrl, '_blank', 'noopener,noreferrer');
    const ok = await copying;
    setCopied(ok ? 'copied' : 'manual');
  }

  return (
    <VStack gap={6}>
      <HStack gap={3} justify="between" align="center" wrap="wrap">
        <VStack gap={1}>
          <Text type="supporting" color="secondary">
            New learning path
          </Text>
          <Heading level={1}>{path.subject}</Heading>
        </VStack>
        <Button label="Back to home" variant="ghost" href="/learn" />
      </HStack>

      <Stepper activeStep={0} label="Path setup progress" density="compact">
        {SETUP_STEPS.map((label, index) => (
          <Step key={label} step={index} label={label} />
        ))}
      </Stepper>

      <Pip message="Copy this prompt into your favourite AI. It will write your whole roadmap as a CSV file!" />

      <Card padding={6}>
        <VStack gap={4}>
          <Heading level={2}>1. Copy the prompt</Heading>
          <Text type="body" color="secondary">
            It is made from your answers. Paste it into any AI chat, then save the answer as a .csv
            file, or just copy the text.
          </Text>
          <HStack gap={2} wrap="wrap">
            <Button
              label={copied === 'copied' ? 'Copied!' : 'Copy prompt'}
              variant="primary"
              onClick={() => void copy()}
            />
            {AI_TOOLS.map((tool) => (
              <Button
                key={tool.name}
                label={`Copy & open ${tool.name}`}
                variant="secondary"
                onClick={() => void copy(tool.url)}
              />
            ))}
          </HStack>
          {copied === 'manual' ? (
            <Banner
              status="warning"
              title="Your browser blocked copying"
              description="The prompt is selected below: press Ctrl+C (or ⌘C) to copy it."
            />
          ) : null}
          <pre
            ref={promptRef}
            aria-label="Your AI prompt"
            tabIndex={0}
            className="max-h-96 overflow-auto rounded-lg border border-border bg-surface p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-primary"
          >
            {prompt}
          </pre>
        </VStack>
      </Card>

      <Card padding={6}>
        <VStack gap={3}>
          <Heading level={2}>Tips</Heading>
          <ul className="list-disc space-y-1 pl-5 text-sm text-secondary">
            <li>
              Long roadmaps often come in parts. When the AI stops, reply{' '}
              <strong className="text-primary">continue</strong> until it is done. You can paste all
              the parts together in the next step.
            </li>
            <li>Paid or “thinking” models usually make fewer mistakes in the file.</li>
            <li>
              If something in the file is wrong, CodeQuest lists every problem and gives you a
              fix-it prompt for the AI.
            </li>
          </ul>
        </VStack>
      </Card>

      <Card padding={6}>
        <VStack gap={3}>
          <Heading level={2}>2. Upload the CSV</Heading>
          <Banner
            status="info"
            title="Coming in the next build step"
            description="Uploading the file (or pasting the text), checking it and building your path is MVP step 4."
          />
          <Text type="supporting" color="secondary">
            Your answers are saved: you can come back to this page from{' '}
            <Link href="/learn">your home page</Link> at any time.
          </Text>
        </VStack>
      </Card>
    </VStack>
  );
}
