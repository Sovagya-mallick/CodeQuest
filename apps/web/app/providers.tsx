'use client';

import Link from 'next/link';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { LinkProvider } from '@astryxdesign/core/Link';
import { defaultThemeSlug, themes } from '@/astryx-themes';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ServiceWorker } from '@/features/pwa/ServiceWorker';
import { type Appearance, saveAppearanceCookie } from '@/lib/appearance';

interface AppearanceContextValue {
  appearance: Appearance;
  setAppearance: (appearance: Appearance) => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

/** Current light/dark preference and a setter that also saves it. */
export function useAppearance(): AppearanceContextValue {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error('useAppearance must be used inside <Providers>');
  return value;
}

/** Client-side providers: Astryx theme and mode, Next.js routing for Astryx links, and auth. */
export function Providers({
  initialAppearance,
  children,
}: {
  initialAppearance: Appearance;
  children: React.ReactNode;
}) {
  const [appearance, setAppearanceState] = useState(initialAppearance);
  const setAppearance = useCallback((next: Appearance) => {
    setAppearanceState(next);
    saveAppearanceCookie(next);
  }, []);
  const value = useMemo(() => ({ appearance, setAppearance }), [appearance, setAppearance]);

  return (
    <AppearanceContext value={value}>
      <Theme theme={themes[defaultThemeSlug]} mode={appearance}>
        <LinkProvider component={Link}>
          <AuthProvider>{children}</AuthProvider>
          <ServiceWorker />
        </LinkProvider>
      </Theme>
    </AppearanceContext>
  );
}
