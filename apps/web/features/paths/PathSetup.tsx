'use client';

import type { ConfirmImportResponse, ImportResponse, PathPromptResponse } from '@codequest/shared';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Pip } from '@/components/pip/Pip';
import {
  Banner,
  Button,
  Card,
  Heading,
  HStack,
  Step,
  Stepper,
  Text,
  VStack,
} from '@/components/ui';
import { FullPageSpinner } from '@/features/auth/AuthShell';
import { ApiError, api } from '@/lib/api';
import { track } from '@/lib/analytics';
import { AI_TOOLS } from './ai-tools';
import { CopyBox } from './CopyButton';
import { ImportErrors, ImportPreviewPanel } from './ImportReport';
import { ImportUpload } from './ImportUpload';

const SETUP_STEPS = ['Copy the prompt', 'Upload the CSV', 'Check and confirm'] as const;

type Load =
  | { kind: 'loading' }
  | { kind: 'ready'; data: PathPromptResponse; initialImport: ImportResponse | null }
  | { kind: 'error'; message: string; notFound: boolean };

/**
 * Path setup (LLD section 13.1, `/paths/[id]/setup`): copy the prompt, upload
 * or paste the CSV, check it, confirm. The current import id is kept in the
 * URL (`?import=`), so a reload comes back to the same preview.
 */
export function PathSetup({ pathId }: { pathId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const importParam = useSearchParams().get('import');
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [result, setResult] = useState<ImportResponse | null | undefined>(undefined);
  const [copiedOnce, setCopiedOnce] = useState(false);
  const [built, setBuilt] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await api<PathPromptResponse>(`/paths/${pathId}/prompt`);
        let initialImport: ImportResponse | null = null;
        if (importParam) {
          const found = await api<ImportResponse>(`/imports/${importParam}`).catch(() => null);
          if (
            found &&
            found.pathId === pathId &&
            ['failed', 'ready_for_review'].includes(found.status)
          ) {
            initialImport = found;
          }
        }
        if (active) setLoad({ kind: 'ready', data, initialImport });
      } catch (error) {
        if (!active) return;
        const notFound = error instanceof ApiError && error.status === 404;
        setLoad({
          kind: 'error',
          notFound,
          message: notFound
            ? 'This learning path does not exist, or it is not yours.'
            : error instanceof ApiError
              ? error.message
              : 'Could not load this page.',
        });
      }
    })();
    return () => {
      active = false;
    };
    // Only on first load; later changes to ?import= come from this page itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const current = result === undefined ? load.initialImport : result;

  const showResult = (next: ImportResponse | null) => {
    setResult(next);
    router.replace(next ? `${pathname}?import=${next.id}` : pathname, { scroll: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const header = (
    <HStack gap={3} justify="between" align="center" wrap="wrap">
      <VStack gap={1}>
        <Text type="supporting" color="secondary">
          New learning path
        </Text>
        <Heading level={1}>{path.subject}</Heading>
      </VStack>
      <Button label="Back to home" variant="ghost" href="/learn" />
    </HStack>
  );

  if (built || path.status !== 'draft') {
    return (
      <VStack gap={6}>
        {header}
        <Card padding={6}>
          <VStack gap={4}>
            <Pip
              size="lg"
              mood={built ? 'cheer' : 'idle'}
              message={
                built
                  ? 'Woohoo! Your path is ready. Your first lesson is unlocked!'
                  : 'This path is already set up.'
              }
            />
            {current?.preview ? (
              <Text type="body" color="secondary">
                {current.preview.counts.topics} topics · {current.preview.counts.sections} lessons ·{' '}
                {current.preview.counts.questions} questions
              </Text>
            ) : null}
            <HStack gap={3}>
              <Button label="Go to my path" variant="primary" href={`/learn/${pathId}`} />
            </HStack>
          </VStack>
        </Card>
      </VStack>
    );
  }

  const activeStep = current ? 2 : copiedOnce ? 1 : 0;

  return (
    <VStack gap={6}>
      {header}
      <Stepper activeStep={activeStep} label="Path setup progress" density="compact">
        {SETUP_STEPS.map((label, index) => (
          <Step key={label} step={index} label={label} />
        ))}
      </Stepper>

      {current?.status === 'failed' ? (
        <Card padding={6}>
          <ImportErrors result={current} onRetry={() => showResult(null)} />
        </Card>
      ) : current?.status === 'ready_for_review' ? (
        <Card padding={6}>
          <ImportPreviewPanel
            result={current}
            onConfirm={async () => {
              await api<ConfirmImportResponse>(`/imports/${current.id}/confirm`, {
                method: 'POST',
              });
              track('import_confirmed', {
                promptVersion: current.promptVersion,
                rows: current.rowCount,
                warnings: current.warningCount,
              });
              setBuilt(true);
              router.replace(pathname, { scroll: false });
            }}
            onDiscard={async () => {
              await api(`/imports/${current.id}/discard`, { method: 'POST' });
              showResult(null);
            }}
          />
        </Card>
      ) : (
        <>
          <Pip message="Copy this prompt into your favourite AI. It will write your whole roadmap as a CSV file!" />
          <Card padding={6}>
            <VStack gap={4}>
              <Heading level={2}>1. Copy the prompt</Heading>
              <Text type="body" color="secondary">
                It is made from your answers. Paste it into any AI chat, then save the answer as a
                .csv file, or just copy the text.
              </Text>
              <CopyBox
                text={prompt}
                label="Your AI prompt"
                buttonLabel="Copy prompt"
                onCopied={() => {
                  setCopiedOnce(true);
                  track('prompt_copied');
                }}
                extraButtons={(copy) =>
                  AI_TOOLS.map((tool) => (
                    <Button
                      key={tool.name}
                      label={`Copy & open ${tool.name}`}
                      variant="secondary"
                      onClick={() => {
                        // Start copying while this page has focus, then open the tab.
                        const copying = copy();
                        window.open(tool.url, '_blank', 'noopener,noreferrer');
                        void copying;
                      }}
                    />
                  ))
                }
              />
              <ul className="list-disc space-y-1 pl-5 text-sm text-secondary">
                <li>
                  Long roadmaps often come in parts. When the AI stops, reply{' '}
                  <strong className="text-primary">continue</strong> until it is done, then paste
                  all the parts together below.
                </li>
                <li>Paid or “thinking” models usually make fewer mistakes in the file.</li>
              </ul>
            </VStack>
          </Card>

          <Card padding={6}>
            <VStack gap={4}>
              <Heading level={2}>2. Upload the CSV</Heading>
              <ImportUpload pathId={path.id} onDone={showResult} />
            </VStack>
          </Card>
        </>
      )}
    </VStack>
  );
}
