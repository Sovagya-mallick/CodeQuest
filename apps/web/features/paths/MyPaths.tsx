'use client';

import type { Me, PathSummary } from '@codequest/shared';
import { useEffect, useState } from 'react';
import { Banner, Button, Card, Heading, HStack, Text, VStack } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { describeError } from '@/features/auth/form-errors';
import { api } from '@/lib/api';

type Lists =
  | { kind: 'loading' }
  | { kind: 'ready'; current: PathSummary[]; archived: PathSummary[] }
  | { kind: 'error'; message: string };

/** "My paths": switch, archive, restore and delete learning paths (LLD section 10.2). */
export function MyPaths() {
  const { logout, setUser } = useAuth();
  const [lists, setLists] = useState<Lists>({ kind: 'loading' });
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      api<{ items: PathSummary[] }>('/paths'),
      api<{ items: PathSummary[] }>('/paths?archived=true'),
    ])
      .then(
        ([current, archived]) =>
          active && setLists({ kind: 'ready', current: current.items, archived: archived.items }),
      )
      .catch(
        (error: unknown) =>
          active &&
          setLists({
            kind: 'error',
            message: describeError(error).form ?? 'Could not load your paths.',
          }),
      );
    return () => {
      active = false;
    };
  }, [reloads]);

  const run = async (id: string, action: () => Promise<unknown>) => {
    setBusy(id);
    setActionError(null);
    try {
      await action();
      setReloads((n) => n + 1);
    } catch (error) {
      setActionError(describeError(error).form ?? 'That did not work. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const actions: PathActions = {
    busy,
    makeActive: (id) =>
      run(id, async () =>
        setUser(await api<Me>('/me/active-path', { method: 'POST', body: { pathId: id } })),
      ),
    archive: (id) =>
      run(id, () => api(`/paths/${id}`, { method: 'PATCH', body: { status: 'archived' } })),
    restore: (id) =>
      run(id, () => api(`/paths/${id}`, { method: 'PATCH', body: { status: 'active' } })),
    remove: (id) => run(id, () => api(`/paths/${id}`, { method: 'DELETE' })),
  };

  return (
    <VStack gap={6}>
      <HStack gap={3} justify="between" align="center" wrap="wrap">
        <Heading level={1}>My paths</Heading>
        <HStack gap={2}>
          <Button label="Learn" variant="ghost" href="/learn" />
          <Button label="Settings" variant="ghost" href="/settings" />
          <Button label="Log out" variant="ghost" onClick={() => void logout()} />
        </HStack>
      </HStack>
      {actionError ? <Banner status="error" title={actionError} /> : null}

      {lists.kind === 'loading' ? (
        <Text type="body" color="secondary">
          Loading your paths…
        </Text>
      ) : lists.kind === 'error' ? (
        <Banner status="error" title={lists.message} />
      ) : (
        <>
          {lists.current.length === 0 ? (
            <Text type="body" color="secondary">
              You have no learning paths yet.
            </Text>
          ) : (
            <VStack gap={3}>
              {lists.current.map((p) => (
                <PathRow key={p.id} path={p} actions={actions} />
              ))}
            </VStack>
          )}
          <HStack gap={3}>
            <Button label="Start a new path" variant="secondary" href="/onboarding" />
          </HStack>
          {lists.archived.length > 0 ? (
            <VStack gap={3}>
              <Heading level={2}>Archived</Heading>
              {lists.archived.map((p) => (
                <PathRow key={p.id} path={p} actions={actions} />
              ))}
            </VStack>
          ) : null}
        </>
      )}
    </VStack>
  );
}

interface PathActions {
  busy: string | null;
  makeActive: (id: string) => Promise<void>;
  archive: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

function PathRow({ path, actions }: { path: PathSummary; actions: PathActions }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isBusy = actions.busy === path.id;
  const disabled = actions.busy !== null;
  const { status } = path;

  const detail =
    status === 'draft'
      ? 'Setup not finished'
      : `${path.topicCount} topics · ${path.sectionCount} lessons${path.isActive ? ' · Current path' : ''}`;

  return (
    <Card padding={4}>
      <VStack gap={3}>
        <VStack gap={1}>
          <Heading level={3}>{path.subject}</Heading>
          <Text type="supporting" color="secondary">
            {detail}
          </Text>
        </VStack>
        {confirmDelete ? (
          <VStack gap={2}>
            <Text type="body">
              Delete “{path.subject}” and all its progress? This cannot be undone.
            </Text>
            <HStack gap={2} wrap="wrap">
              <Button
                label="Delete for good"
                variant="destructive"
                isLoading={isBusy}
                isDisabled={disabled}
                onClick={() => void actions.remove(path.id)}
              />
              <Button label="Keep it" variant="ghost" onClick={() => setConfirmDelete(false)} />
            </HStack>
          </VStack>
        ) : (
          <HStack gap={2} wrap="wrap">
            {status === 'draft' ? (
              <Button label="Continue setup" variant="primary" href={`/paths/${path.id}/setup`} />
            ) : null}
            {status === 'active' ? (
              <Button label="Open" variant="primary" href={`/learn/${path.id}`} />
            ) : null}
            {status === 'active' && !path.isActive ? (
              <Button
                label="Make current"
                variant="secondary"
                isDisabled={disabled}
                isLoading={isBusy}
                onClick={() => void actions.makeActive(path.id)}
              />
            ) : null}
            {status === 'active' ? (
              <Button
                label="Archive"
                variant="ghost"
                isDisabled={disabled}
                onClick={() => void actions.archive(path.id)}
              />
            ) : null}
            {status === 'archived' ? (
              <Button
                label="Restore"
                variant="secondary"
                isDisabled={disabled}
                isLoading={isBusy}
                onClick={() => void actions.restore(path.id)}
              />
            ) : null}
            <Button
              label="Delete"
              variant="ghost"
              isDisabled={disabled}
              onClick={() => setConfirmDelete(true)}
            />
          </HStack>
        )}
      </VStack>
    </Card>
  );
}
