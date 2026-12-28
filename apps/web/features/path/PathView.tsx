'use client';

import type { PathTree, PathTreeSection, PathTreeTopic } from '@codequest/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PipSays } from '@/components/pip/Pip';
import { Banner, Button, Heading, HStack, ProgressBar, Text, VStack } from '@/components/ui';
import { FullPageSpinner } from '@/features/auth/AuthShell';
import { startSession } from '@/features/lesson/start';
import { StatsBar } from '@/features/stats/StatsBar';
import { useStats } from '@/features/stats/useStats';
import { ApiError, api } from '@/lib/api';
import { track } from '@/lib/analytics';
import { unitColor, waveOffset } from './unit-colors';

type Load =
  | { kind: 'loading' }
  | { kind: 'ready'; tree: PathTree }
  | { kind: 'error'; message: string; notFound: boolean };

type Selected = { kind: 'section'; id: string } | { kind: 'checkpoint'; topicId: string } | null;

/**
 * The path screen (LLD section 13.1): each topic is a coloured unit; its
 * lessons are nodes on a winding road, ending with the topic's checkpoint.
 */
export function PathView({ pathId }: { pathId: string }) {
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [selected, setSelected] = useState<Selected>(null);
  const nextRef = useRef<HTMLLIElement | null>(null);
  const stats = useStats();

  useEffect(() => {
    let active = true;
    api<PathTree>(`/paths/${pathId}`)
      .then((tree) => {
        if (!active) return;
        if (tree.path.status === 'draft') return router.replace(`/paths/${pathId}/setup`);
        setLoad({ kind: 'ready', tree });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const notFound = error instanceof ApiError && error.status === 404;
        setLoad({
          kind: 'error',
          notFound,
          message: notFound
            ? 'This learning path does not exist, or it is not yours.'
            : error instanceof ApiError
              ? error.message
              : 'Could not load your path.',
        });
      });
    return () => {
      active = false;
    };
  }, [pathId, router]);

  // Bring the next lesson into view once the road is drawn.
  useEffect(() => {
    if (load.kind === 'ready')
      nextRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [load.kind]);

  if (load.kind === 'loading') return <FullPageSpinner label="Loading your path…" />;
  if (load.kind === 'error') {
    return (
      <VStack gap={4}>
        <Banner status="error" title={load.message} />
        <HStack gap={3}>
          <Button label="My paths" variant="secondary" href="/paths" />
          {!load.notFound && (
            <Button label="Try again" variant="primary" onClick={() => location.reload()} />
          )}
        </HStack>
      </VStack>
    );
  }

  const { tree } = load;
  const { progress, next } = tree;
  const finished = next === null && progress.totalSections > 0;
  const isNextSection = (id: string) => next?.type === 'section' && next.id === id;
  const isNextCheckpoint = (topicId: string) =>
    next?.type === 'checkpoint' && next.topicId === topicId;

  return (
    <VStack gap={6}>
      <div className="sticky top-0 z-10 -mx-4 border-b border-border bg-body/95 px-4 py-3 backdrop-blur">
        <div className="mb-3">
          <StatsBar stats={stats} />
        </div>
        <HStack gap={3} justify="between" align="center" wrap="wrap">
          <VStack gap={1}>
            <Heading level={1}>{tree.path.subject}</Heading>
            <Text type="supporting" color="secondary">
              {progress.completedSections} of {progress.totalSections} lessons · {progress.percent}%
            </Text>
          </VStack>
          <HStack gap={2}>
            <Button label="My paths" variant="ghost" href="/paths" />
            <Button label="Profile" variant="ghost" href="/profile" />
          </HStack>
        </HStack>
        <div className="mt-2">
          <ProgressBar label="Path progress" isLabelHidden value={progress.percent} max={100} />
        </div>
      </div>

      {finished ? (
        <PipSays size="lg" moment="pathComplete" />
      ) : progress.completedSections === 0 ? (
        <PipSays moment="pathStart" />
      ) : null}

      {tree.topics.map((topic, ti) => (
        <Unit
          key={topic.id}
          topic={topic}
          index={ti}
          selected={selected}
          onSelect={setSelected}
          isNextSection={isNextSection}
          isNextCheckpoint={isNextCheckpoint}
          nextRef={nextRef}
        />
      ))}
    </VStack>
  );
}

function Unit({
  topic,
  index,
  selected,
  onSelect,
  isNextSection,
  isNextCheckpoint,
  nextRef,
}: {
  topic: PathTreeTopic;
  index: number;
  selected: Selected;
  onSelect: (s: Selected) => void;
  isNextSection: (id: string) => boolean;
  isNextCheckpoint: (topicId: string) => boolean;
  nextRef: React.RefObject<HTMLLIElement | null>;
}) {
  const color = unitColor(index);
  const sections = topic.subtopics.flatMap((s) => s.sections);
  const done = sections.filter((s) => s.state === 'completed').length;
  let step = 0; // position along the road, for the wave

  return (
    <section aria-labelledby={`unit-${topic.id}`} className="flex flex-col gap-4">
      <div className={`rounded-2xl border px-5 py-4 ${color.banner}`}>
        <div className="text-sm font-medium opacity-80">Unit {topic.position}</div>
        <h2 id={`unit-${topic.id}`} className="text-xl font-semibold">
          {topic.title}
        </h2>
        <div className="text-sm opacity-80">
          {done} of {sections.length} lessons
        </div>
      </div>

      <ol className="flex flex-col items-center gap-3 py-2">
        {topic.subtopics.map((sub) => (
          <li key={sub.id} className="flex w-full flex-col items-center gap-3">
            <div className="text-xs font-medium tracking-wide text-secondary uppercase">
              {sub.title}
            </div>
            <ol className="flex flex-col items-center gap-4">
              {sub.sections.map((section) => {
                const offset = waveOffset(step++);
                const isNext = isNextSection(section.id);
                const isSelected = selected?.kind === 'section' && selected.id === section.id;
                return (
                  <li
                    key={section.id}
                    ref={isNext ? nextRef : undefined}
                    style={{ transform: `translateX(${offset}px)` }}
                  >
                    <LessonNode
                      section={section}
                      nodeClass={color.node}
                      isNext={isNext}
                      isSelected={isSelected}
                      onClick={() =>
                        onSelect(isSelected ? null : { kind: 'section', id: section.id })
                      }
                    />
                    {isSelected ? (
                      <LessonCard section={section} onClose={() => onSelect(null)} />
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
        <li
          ref={isNextCheckpoint(topic.id) ? nextRef : undefined}
          className="flex flex-col items-center gap-2 pt-2"
        >
          <CheckpointNode
            topic={topic}
            isNext={isNextCheckpoint(topic.id)}
            isSelected={selected?.kind === 'checkpoint' && selected.topicId === topic.id}
            onClick={() =>
              onSelect(
                selected?.kind === 'checkpoint' && selected.topicId === topic.id
                  ? null
                  : { kind: 'checkpoint', topicId: topic.id },
              )
            }
          />
        </li>
      </ol>
    </section>
  );
}

const NODE_BASE =
  'relative flex size-16 items-center justify-center rounded-full text-2xl font-semibold shadow-[0_4px_0_var(--color-shadow)] transition active:translate-y-1 active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent';

function LessonNode({
  section,
  nodeClass,
  isNext,
  isSelected,
  onClick,
}: {
  section: PathTreeSection;
  nodeClass: string;
  isNext: boolean;
  isSelected: boolean;
  onClick: () => void;
}) {
  const stateLabel =
    section.state === 'completed'
      ? 'completed'
      : section.state === 'unlocked'
        ? 'unlocked'
        : 'locked';
  const look =
    section.state === 'completed'
      ? `${nodeClass} text-on-dark`
      : section.state === 'unlocked'
        ? 'bg-accent text-on-accent'
        : 'bg-muted text-disabled';
  return (
    <div className="flex flex-col items-center">
      {isNext ? (
        <div className="mb-2 rounded-lg border border-border bg-surface px-2 py-1 text-xs font-semibold text-accent">
          START
        </div>
      ) : null}
      <button
        type="button"
        onClick={onClick}
        aria-expanded={isSelected}
        aria-label={`${section.title}, ${stateLabel}${section.crowns ? `, ${section.crowns} crowns` : ''}`}
        className={`${NODE_BASE} ${look} ${isNext ? 'ring-4 ring-accent/30' : ''}`}
      >
        <span aria-hidden>
          {section.state === 'completed' ? '✓' : section.state === 'unlocked' ? '★' : '🔒'}
        </span>
        {section.crowns > 0 ? (
          <span
            aria-hidden
            className="absolute -right-2 -bottom-1 rounded-full border border-border bg-surface px-1.5 text-xs text-primary"
          >
            👑{section.crowns}
          </span>
        ) : null}
      </button>
    </div>
  );
}

function LessonCard({ section, onClose }: { section: PathTreeSection; onClose: () => void }) {
  const text =
    section.state === 'locked'
      ? 'Finish the lessons before this one to unlock it.'
      : section.state === 'completed'
        ? section.crowns >= 3
          ? 'Mastered! Replay it any time for practice.'
          : 'Replay it on another day with 90% or more to earn a crown.'
        : `${section.questionCount} questions · about 5 minutes`;
  return (
    <div
      role="dialog"
      aria-label={section.title}
      className="relative z-[1] mt-3 w-72 rounded-xl border border-border bg-surface p-4 shadow-lg"
    >
      <VStack gap={3}>
        <VStack gap={1}>
          <Text type="label">{section.title}</Text>
          <Text type="supporting" color="secondary">
            {text}
          </Text>
        </VStack>
        {section.state !== 'locked' ? (
          <StartButton
            label={section.state === 'completed' ? 'Practise again' : 'Start lesson'}
            target={{ sectionId: section.id }}
          />
        ) : null}
        <Button label="Close" variant="ghost" size="sm" onClick={onClose} />
      </VStack>
    </div>
  );
}

function CheckpointNode({
  topic,
  isNext,
  isSelected,
  onClick,
}: {
  topic: PathTreeTopic;
  isNext: boolean;
  isSelected: boolean;
  onClick: () => void;
}) {
  const { unlocked, passed } = topic.checkpoint;
  const look = passed
    ? 'bg-yellow-vivid text-on-dark'
    : unlocked
      ? 'bg-accent text-on-accent'
      : 'bg-muted text-disabled';
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={onClick}
        aria-expanded={isSelected}
        aria-label={`Checkpoint for ${topic.title}, ${passed ? 'passed' : unlocked ? 'unlocked' : 'locked'}`}
        className={`${NODE_BASE} size-20 ${look} ${isNext ? 'ring-4 ring-accent/30' : ''}`}
      >
        <span aria-hidden>🏆</span>
      </button>
      <Text type="supporting" color="secondary">
        Checkpoint
      </Text>
      {isSelected ? (
        <div
          role="dialog"
          aria-label="Checkpoint"
          className="w-72 rounded-xl border border-border bg-surface p-4 shadow-lg"
        >
          <VStack gap={3}>
            <Text type="supporting" color="secondary">
              {passed
                ? 'Passed! The next unit is open. Take it again any time for practice.'
                : unlocked
                  ? 'A test with questions from the whole unit. Score 70% or more to open the next unit.'
                  : `Finish every lesson in ${topic.title} to unlock the checkpoint.`}
            </Text>
            {unlocked ? (
              <StartButton
                label={passed ? 'Practise checkpoint' : 'Start checkpoint'}
                target={{ topicId: topic.id }}
              />
            ) : null}
          </VStack>
        </div>
      ) : null}
    </div>
  );
}

/** Starts a lesson or checkpoint session and opens the player. */
function StartButton({
  label,
  target,
}: {
  label: string;
  target: { sectionId: string } | { topicId: string };
}) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      const session = await startSession(target);
      track('lesson_started', { kind: session.kind });
      router.push(`/lesson/${session.id}`);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : 'Could not start. Check your connection and try again.',
      );
      setStarting(false);
    }
  };
  return (
    <VStack gap={2}>
      <Button
        label={label}
        variant="primary"
        width="100%"
        isLoading={starting}
        onClick={() => void start()}
      />
      {error ? (
        <p role="alert" className="text-sm text-text-error">
          {error}
        </p>
      ) : null}
    </VStack>
  );
}
