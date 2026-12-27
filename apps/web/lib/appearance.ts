// Light/dark mode preference. Stored in a cookie so the server renders the right
// mode on the first paint (no flash of the wrong theme, no hydration mismatch).

export const APPEARANCES = ['system', 'light', 'dark'] as const;
export type Appearance = (typeof APPEARANCES)[number];

export const APPEARANCE_COOKIE = 'cq_appearance';

export function parseAppearance(value: string | undefined): Appearance {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function saveAppearanceCookie(appearance: Appearance): void {
  document.cookie =
    appearance === 'system'
      ? `${APPEARANCE_COOKIE}=; path=/; max-age=0; samesite=lax`
      : `${APPEARANCE_COOKIE}=${appearance}; path=/; max-age=31536000; samesite=lax`;
}
