'use client';

import { useState } from 'react';
import { Banner, Button } from '@/components/ui';

/** Copies text; falls back to selecting `fallbackEl` when the Clipboard API is blocked. */
export async function copyText(text: string, fallbackEl: HTMLElement | null): Promise<boolean> {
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

/** A read-only box with the text and a Copy button above it. */
export function CopyBox({
  text,
  label,
  buttonLabel = 'Copy',
  extraButtons,
  onCopied,
}: {
  text: string;
  label: string;
  buttonLabel?: string;
  onCopied?: () => void;
  extraButtons?: (copy: () => Promise<void>) => React.ReactNode;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [box, setBox] = useState<HTMLPreElement | null>(null);

  const copy = async () => {
    const ok = await copyText(text, box);
    setState(ok ? 'copied' : 'manual');
    onCopied?.();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button
          label={state === 'copied' ? 'Copied!' : buttonLabel}
          variant="primary"
          onClick={() => void copy()}
        />
        {extraButtons?.(copy)}
      </div>
      {state === 'manual' ? (
        <Banner
          status="warning"
          title="Your browser blocked copying"
          description="The text is selected below: press Ctrl+C (or ⌘C) to copy it."
        />
      ) : null}
      <pre
        ref={setBox}
        aria-label={label}
        tabIndex={0}
        className="max-h-96 overflow-auto rounded-lg border border-border bg-surface p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-primary"
      >
        {text}
      </pre>
    </div>
  );
}
