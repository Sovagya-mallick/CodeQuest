// Placeholder for Pip the fox until the Lottie animations exist (LLD section 13.5).
// Uses only Tailwind classes built on Astryx tokens, so it follows light and dark mode.

const SIZES = { sm: 'size-10 text-2xl', md: 'size-16 text-4xl', lg: 'size-24 text-6xl' } as const;

export function Pip({ size = 'md', message }: { size?: keyof typeof SIZES; message?: string }) {
  return (
    <div className="flex items-center gap-3">
      <div
        aria-hidden
        className={`${SIZES[size]} flex shrink-0 items-center justify-center rounded-full bg-orange-subtle`}
      >
        🦊
      </div>
      {message ? (
        <p className="relative rounded-lg border border-border bg-surface px-3 py-2 text-sm text-primary">
          {message}
        </p>
      ) : null}
    </div>
  );
}
