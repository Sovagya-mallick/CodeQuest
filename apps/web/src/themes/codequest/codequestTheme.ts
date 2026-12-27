// CodeQuest's Astryx theme source (LLD section 13.2).
// Edit this file, then run `pnpm theme:build` to regenerate the built theme
// (JS module + CSS) that the app imports through ./astryx-themes.ts.
import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';

// Pip's fox orange. Light mode uses a deeper orange so white text on it passes
// WCAG AA (4.5:1); dark mode uses a lighter orange with dark text on it.
const ORANGE_LIGHT = '#c2410c'; // Tailwind orange-700
const ORANGE_DARK = '#fb923c'; // Tailwind orange-400

export const codequestTheme = defineTheme({
  name: 'codequest',
  extends: neutralTheme,
  tokens: {
    // [light, dark] pairs switch automatically with the color mode.
    '--color-accent': [ORANGE_LIGHT, ORANGE_DARK],
    '--color-on-accent': ['#ffffff', '#1c1917'],
    '--color-text-accent': [ORANGE_LIGHT, '#fdba74'],
    '--color-icon-accent': [ORANGE_LIGHT, '#fdba74'],
    '--color-accent-muted': ['#c2410c1a', '#fb923c26'],
    // Friendlier, rounder corners than neutral.
    '--radius-inner': '0.5rem',
    '--radius-element': '0.75rem',
    '--radius-container': '1rem',
  },
});
