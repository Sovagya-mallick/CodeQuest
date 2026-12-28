'use client';

import { IMPORT_LIMITS, type ImportResponse } from '@codequest/shared';
import { useState } from 'react';
import { Banner, Button, FileInput, Tab, TabList, Text, TextArea, VStack } from '@/components/ui';
import { describeError } from '@/features/auth/form-errors';
import { ApiError, api } from '@/lib/api';
import { track } from '@/lib/analytics';

const MAX_MB = IMPORT_LIMITS.maxFileBytes / 1024 / 1024;

/** Checks size and encoding in the browser, so obvious problems need no upload. */
async function checkFile(file: File): Promise<string | null> {
  if (file.size === 0) return 'The file is empty.';
  if (file.size > IMPORT_LIMITS.maxFileBytes) return `The file is larger than ${MAX_MB} MB.`;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    return 'This is not a UTF-8 text file. In Excel or Google Sheets, save it as "CSV UTF-8", or paste the text instead.';
  }
  return null;
}

/** Path setup, step 2: upload a file or paste the AI's answer. */
export function ImportUpload({
  pathId,
  onDone,
}: {
  pathId: string;
  onDone: (result: ImportResponse) => void;
}) {
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pastedBytes = new Blob([text]).size;
  const canSubmit = mode === 'file' ? file !== null : text.trim().length > 0;

  async function submit() {
    setError(null);
    let data: Blob | string;
    let fileName: string;
    if (mode === 'file') {
      if (!file) return;
      const problem = await checkFile(file);
      if (problem) return setError(problem);
      data = file;
      fileName = file.name;
    } else {
      if (pastedBytes > IMPORT_LIMITS.maxFileBytes) {
        return setError(`The text is larger than ${MAX_MB} MB.`);
      }
      data = text;
      fileName = '';
    }

    setBusy(true);
    try {
      const query = new URLSearchParams({ pathId, fileName }).toString();
      const result = await api<ImportResponse>(`/imports?${query}`, {
        method: 'POST',
        rawBody: { data, contentType: 'text/csv' },
      });
      track('import_uploaded', {
        source: fileName ? 'file' : 'paste',
        status: result.status,
        rows: result.rowCount,
        errors: result.errorCount,
        warnings: result.warningCount,
        promptVersion: result.promptVersion,
      });
      if (result.status === 'failed') {
        track('import_failed', {
          errorCodes: [
            ...new Set(result.issues.filter((i) => i.level === 'error').map((i) => i.code)),
          ].slice(0, 10),
          promptVersion: result.promptVersion,
        });
      }
      onDone(result);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 413
          ? `The file is larger than ${MAX_MB} MB.`
          : (describeError(err).form ?? 'Upload failed. Please try again.'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <VStack gap={4}>
      <TabList value={mode} onChange={(v) => (setMode(v as 'file' | 'paste'), setError(null))}>
        <Tab value="file" label="Upload a file" />
        <Tab value="paste" label="Paste the text" />
      </TabList>

      {mode === 'file' ? (
        <FileInput
          label="Roadmap file"
          description={`The .csv file the AI made (up to ${MAX_MB} MB).`}
          accept=".csv,.txt,text/csv,text/plain"
          mode="dropzone"
          value={file}
          onChange={(f) => (setFile(Array.isArray(f) ? (f[0] ?? null) : f), setError(null))}
        />
      ) : (
        <VStack gap={2}>
          <TextArea
            label="The AI's answer"
            description='Paste everything, including all "continue" parts. Extra text and repeated headers are removed for you.'
            value={text}
            onChange={(v) => (setText(v), setError(null))}
            rows={12}
            hasSpellCheck={false}
          />
          <Text type="supporting" color="secondary">
            {text.split('\n').filter((l) => l.trim()).length} lines
          </Text>
        </VStack>
      )}

      {error ? <Banner status="error" title={error} /> : null}

      <div>
        <Button
          label="Check my roadmap"
          variant="primary"
          isDisabled={!canSubmit}
          isLoading={busy}
          onClick={() => void submit()}
        />
      </div>
    </VStack>
  );
}
