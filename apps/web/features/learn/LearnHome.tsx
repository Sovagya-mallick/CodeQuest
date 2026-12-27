'use client';

import type { PathSummary } from '@codequest/shared';
import { useEffect, useState } from 'react';
import { Pip } from '@/components/pip/Pip';
import { Banner, Button, Card, Heading, HStack, Text, VStack } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { VerifyEmailBanner } from '@/features/auth/VerifyEmailBanner';
import { describeError } from '@/features/auth/form-errors';
import { PathView } from '@/features/path/PathView';
import { api } from '@/lib/api';

type Paths =
  | { kind: 'loading' }
  | { kind: 'ready'; items: PathSummary[] }
  | { kind: 'error'; message: string };

/**
 * Home for signed-in learners. With a built current path it shows that path's
 * lesson map; otherwise it lists the learner's paths (drafts link to setup).
 */
export function LearnHome() {
  const { user, logout } = useAuth();
  const [paths, setPaths] = useState<Paths>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    api<{ items: PathSummary[] }>('/paths')
      .then(({ items }) => active && setPaths({ kind: 'ready', items }))
      .catch(
        (error: unknown) =>
          active &&
          setPaths({
            kind: 'error',
            message: describeError(error).form ?? 'Could not load your paths.',
          }),
      );
    return () => {
      active = false;
    };
  }, []);

  if (!user) return null;
  const firstName = user.name.split(' ')[0];
  const items = paths.kind === 'ready' ? paths.items : [];
  const active = items.find((p) => p.isActive) ?? items[0];
  const others = items.filter((p) => p !== active);

  if (active?.isActive && active.status === 'active') {
    return (
      <VStack gap={4}>
        <div className="pt-6">
          <VerifyEmailBanner />
        </div>
        <PathView pathId={active.id} />
      </VStack>
    );
  }

  return (
    <VStack gap={6}>
      <HStack gap={3} justify="between" align="center" wrap="wrap">
        <Heading level={1}>Hi, {firstName}!</Heading>
        <HStack gap={2}>
          <Button label="Settings" variant="ghost" href="/settings" />
          <Button label="Log out" variant="ghost" onClick={() => void logout()} />
        </HStack>
      </HStack>
      <VerifyEmailBanner />

      {paths.kind === 'loading' ? (
        <Text type="body" color="secondary">
          Loading your paths…
        </Text>
      ) : paths.kind === 'error' ? (
        <Banner status="error" title={paths.message} />
      ) : !active ? (
        <Card padding={6}>
          <VStack gap={4}>
            <Pip
              size="lg"
              message="You don't have a learning path yet. Let's make your first one!"
            />
            <Text type="body" color="secondary">
              Tell me what you want to learn, and I will give you a prompt to build your roadmap
              with any AI tool.
            </Text>
            <HStack gap={3}>
              <Button label="Start a learning path" variant="primary" href="/onboarding" />
            </HStack>
          </VStack>
        </Card>
      ) : (
        <>
          <PathCard path={active} highlight />
          {others.length > 0 && (
            <VStack gap={3}>
              <Heading level={2}>Your other paths</Heading>
              {others.map((p) => (
                <PathCard key={p.id} path={p} />
              ))}
            </VStack>
          )}
          <HStack gap={3}>
            <Button label="Start another path" variant="secondary" href="/onboarding" />
            <Button label="My paths" variant="ghost" href="/paths" />
          </HStack>
        </>
      )}
    </VStack>
  );
}

function PathCard({ path, highlight = false }: { path: PathSummary; highlight?: boolean }) {
  const isDraft = path.status === 'draft';
  return (
    <Card padding={highlight ? 6 : 4}>
      <VStack gap={3}>
        {highlight ? (
          <Pip
            message={
              isDraft
                ? 'Your roadmap is waiting! Copy the prompt and let an AI write it.'
                : 'Your path is ready. Your first lesson is unlocked!'
            }
          />
        ) : null}
        <HStack gap={3} justify="between" align="center" wrap="wrap">
          <VStack gap={1}>
            <Heading level={highlight ? 2 : 3}>{path.subject}</Heading>
            <Text type="supporting" color="secondary">
              {isDraft
                ? 'Setup not finished: waiting for your roadmap CSV'
                : `${path.topicCount} topics · ${path.sectionCount} lessons`}
            </Text>
          </VStack>
          {!isDraft ? (
            <Button
              label="Open"
              variant={highlight ? 'primary' : 'secondary'}
              href={`/learn/${path.id}`}
            />
          ) : null}
          {isDraft ? (
            <Button
              label="Continue setup"
              variant={highlight ? 'primary' : 'secondary'}
              href={`/paths/${path.id}/setup`}
            />
          ) : null}
        </HStack>
      </VStack>
    </Card>
  );
}
