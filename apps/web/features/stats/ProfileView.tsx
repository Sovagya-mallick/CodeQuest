'use client';

import type { ActivityResponse, MeStats } from '@codequest/shared';
import { useEffect, useState } from 'react';
import { Pip } from '@/components/pip/Pip';
import { Banner, Button, Card, Heading, HStack, VStack } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { ApiError, api } from '@/lib/api';
import { ActivityHeatmap, heatmapStart } from './ActivityHeatmap';

type Load =
  | { kind: 'loading' }
  | { kind: 'ready'; stats: MeStats; activity: ActivityResponse }
  | { kind: 'error'; message: string };

const Tile = ({ icon, label, value }: { icon: string; label: string; value: string }) => (
  <div className="flex min-w-36 flex-1 items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
    <span aria-hidden className="text-2xl">
      {icon}
    </span>
    <div className="flex flex-col">
      <span className="text-xl font-bold text-primary tabular-nums">{value}</span>
      <span className="text-xs text-secondary">{label}</span>
    </div>
  </div>
);

/** /profile: totals, streaks, today's goal and the activity heat map. */
export function ProfileView() {
  const { user } = useAuth();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    (async () => {
      const stats = await api<MeStats>('/me/stats');
      const activity = await api<ActivityResponse>(
        `/me/activity?from=${heatmapStart(stats.today)}&to=${stats.today}`,
      );
      if (active) setLoad({ kind: 'ready', stats, activity });
    })().catch((e: unknown) => {
      if (active)
        setLoad({
          kind: 'error',
          message: e instanceof ApiError ? e.message : 'Could not load your profile.',
        });
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <VStack gap={6}>
      <HStack gap={3} justify="between" align="center" wrap="wrap">
        <Heading level={1}>{user ? user.name : 'Profile'}</Heading>
        <HStack gap={2}>
          <Button label="Learn" variant="ghost" href="/learn" />
          <Button label="My paths" variant="ghost" href="/paths" />
          <Button label="Settings" variant="ghost" href="/settings" />
        </HStack>
      </HStack>

      {load.kind === 'loading' ? (
        <p className="text-secondary">Loading your stats…</p>
      ) : load.kind === 'error' ? (
        <Banner status="error" title={load.message} />
      ) : (
        <>
          <Pip
            message={
              load.stats.streak.todayCounted
                ? `${load.stats.streak.current}-day streak! See you tomorrow.`
                : load.stats.streak.current > 0
                  ? `Do a lesson today to keep your ${load.stats.streak.current}-day streak!`
                  : 'Finish a lesson today to start a streak!'
            }
          />
          <div className="flex flex-wrap gap-3">
            <Tile icon="🔥" label="Day streak" value={String(load.stats.streak.current)} />
            <Tile icon="🏅" label="Longest streak" value={String(load.stats.streak.longest)} />
            <Tile icon="⚡" label="Total XP" value={load.stats.totalXp.toLocaleString()} />
            <Tile
              icon="🎯"
              label="XP today"
              value={`${load.stats.todayXp}/${load.stats.dailyGoalXp}`}
            />
          </div>
          <Card padding={5}>
            <VStack gap={4}>
              <Heading level={2}>Activity</Heading>
              <ActivityHeatmap
                today={load.stats.today}
                days={load.activity.days}
                goal={load.stats.dailyGoalXp}
              />
            </VStack>
          </Card>
        </>
      )}
    </VStack>
  );
}
