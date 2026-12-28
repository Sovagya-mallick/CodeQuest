import type { MetadataRoute } from 'next';

/** Web app manifest (LLD section 13.6): installable on phones and desktops. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CodeQuest',
    short_name: 'CodeQuest',
    description: 'Learn any subject in short daily lessons, from a roadmap your AI writes for you.',
    start_url: '/learn',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#fff7ed',
    theme_color: '#c2410c',
    categories: ['education'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
}
