'use client';

import type { MeStats } from '@codequest/shared';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

/** The learner's XP, streak and daily goal (GET /me/stats); null while loading or on error. */
export function useStats(): MeStats | null {
  const [stats, setStats] = useState<MeStats | null>(null);
  useEffect(() => {
    let active = true;
    api<MeStats>('/me/stats')
      .then((s) => active && setStats(s))
      .catch(() => {
        // The top bar is a nice-to-have: the page works without it.
      });
    return () => {
      active = false;
    };
  }, []);
  return stats;
}
