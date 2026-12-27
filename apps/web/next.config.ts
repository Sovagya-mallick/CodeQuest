import type { NextConfig } from 'next';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

// Local development keeps one .env in the repo root (see .env.example). Next.js
// only reads .env files from apps/web, so copy the browser-safe NEXT_PUBLIC_*
// values from the root file. Server secrets in it are not loaded here.
const rootEnv = new URL('../../.env', import.meta.url);
if (existsSync(rootEnv)) {
  for (const [key, value] of Object.entries(parseEnv(readFileSync(rootEnv, 'utf8')))) {
    if (key.startsWith('NEXT_PUBLIC_') && process.env[key] === undefined) process.env[key] = value;
  }
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Build workspace packages' ESM output as part of the app.
  transpilePackages: ['@codequest/shared'],
  experimental: {
    // Without this, a Server Component importing from the package root would ship every
    // Astryx client component (from Astryx's official Next.js example).
    optimizePackageImports: ['@astryxdesign/core'],
  },
};

export default nextConfig;
