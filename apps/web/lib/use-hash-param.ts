'use client';

import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};

/**
 * Reads a value from the URL fragment (`#token=...`). Email links put tokens
 * there so they are never sent to a server or written to access logs.
 * Returns null during server rendering and when the value is missing.
 */
export function useHashParam(name: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.hash.slice(1)).get(name),
    () => null,
  );
}
