import type { SessionState } from '@codequest/shared';
import { api } from '@/lib/api';

/** Starts a lesson (section) or checkpoint (topic) session; returns its state. */
export function startSession(
  target: { sectionId: string } | { topicId: string },
): Promise<SessionState> {
  return 'sectionId' in target
    ? api<SessionState>(`/sections/${target.sectionId}/sessions`, { method: 'POST' })
    : api<SessionState>(`/topics/${target.topicId}/checkpoint-sessions`, { method: 'POST' });
}
