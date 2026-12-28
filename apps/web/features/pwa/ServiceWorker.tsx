'use client';

import { useEffect } from 'react';

/**
 * Registers /sw.js in production builds only: in development a cached asset
 * would hide code changes.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Not fatal: the app works without offline support.
    });
  }, []);
  return null;
}
