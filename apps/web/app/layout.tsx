import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import './globals.css';
import { APPEARANCE_COOKIE, parseAppearance } from '@/lib/appearance';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: 'CodeQuest', template: '%s · CodeQuest' },
  description:
    'Learn any subject, Duolingo-style: build your roadmap with AI, then learn it in short daily lessons with Pip the fox.',
};

export const viewport: Viewport = {
  themeColor: '#c2410c',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const appearance = parseAppearance((await cookies()).get(APPEARANCE_COOKIE)?.value);

  return (
    <html lang="en" data-theme={appearance === 'system' ? undefined : appearance}>
      <body>
        <Providers initialAppearance={appearance}>{children}</Providers>
      </body>
    </html>
  );
}
