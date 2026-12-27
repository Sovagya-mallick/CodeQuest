import { HttpStatus, Injectable } from '@nestjs/common';
import {
  buildPrompt,
  CURRENT_PROMPT_VERSION,
  daysBetween,
  type Goal,
  LEARNING_RULES,
  type Level,
  derivePathTree,
  localDateString,
  MAX_TARGET_DAYS,
  type MinutesPerDay,
  type OnboardingInput,
  PATH_ERROR_CODES,
  type PathPromptResponse,
  type PathTree,
  type PathStatus,
  type PathSummary,
  SUGGESTED_DAILY_GOAL,
  type UpdatePathRequest,
} from '@codequest/shared';
import type { LearningPath } from '@codequest/db';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../database/prisma.service.js';

const notFound = () => apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Learning path not found.');

/** Prisma returns `date` columns as midnight UTC. */
const dateToString = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function toPathSummary(path: LearningPath, activePathId: string | null): PathSummary {
  return {
    id: path.id,
    subject: path.subject,
    goal: path.goal as Goal,
    level: path.level as Level,
    minutesPerDay: path.minutesPerDay as MinutesPerDay,
    targetDate: dateToString(path.targetDate),
    notes: path.notes,
    status: path.status as PathStatus,
    topicCount: path.topicCount,
    sectionCount: path.sectionCount,
    questionCount: path.questionCount,
    isActive: path.id === activePathId,
    createdAt: path.createdAt.toISOString(),
  };
}

@Injectable()
export class PathsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Saves the onboarding answers as a draft path, makes it the active path and
   * sets the suggested daily goal (LLD section 4.1).
   */
  async createFromOnboarding(userId: string, input: OnboardingInput): Promise<{ pathId: string }> {
    const user = await this.prisma.client.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { timezone: true },
    });
    if (!user) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Please sign in again.');

    if (input.targetDate) {
      const days = daysBetween(localDateString(user.timezone), input.targetDate);
      if (days < 1 || days > MAX_TARGET_DAYS) {
        throw apiError(
          HttpStatus.BAD_REQUEST,
          PATH_ERROR_CODES.targetDateInvalid,
          'Choose a target date between tomorrow and 3 years from now.',
          [{ path: 'targetDate', message: 'Choose a date between tomorrow and 3 years from now.' }],
        );
      }
    }

    return this.prisma.client.$transaction(async (tx) => {
      // Lock the user row so two parallel requests can't both pass the limit check.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const open = await tx.learningPath.count({
        where: { ownerId: userId, status: { not: 'archived' } },
      });
      if (open >= LEARNING_RULES.maxActivePathsPerUser) {
        throw apiError(
          HttpStatus.CONFLICT,
          PATH_ERROR_CODES.pathLimitReached,
          `You can have up to ${LEARNING_RULES.maxActivePathsPerUser} learning paths. Archive or delete one to start another.`,
        );
      }
      const path = await tx.learningPath.create({
        data: {
          ownerId: userId,
          subject: input.subject,
          goal: input.goal,
          level: input.level,
          minutesPerDay: input.minutesPerDay,
          targetDate: input.targetDate ? new Date(`${input.targetDate}T00:00:00Z`) : null,
          notes: input.notes,
        },
      });
      await tx.user.update({
        where: { id: userId },
        data: { activePathId: path.id, dailyGoalXp: SUGGESTED_DAILY_GOAL[input.minutesPerDay] },
      });
      return { pathId: path.id };
    });
  }

  async list(userId: string, archived = false): Promise<PathSummary[]> {
    const [user, paths] = await Promise.all([
      this.prisma.client.user.findUnique({ where: { id: userId }, select: { activePathId: true } }),
      this.prisma.client.learningPath.findMany({
        where: { ownerId: userId, status: archived ? 'archived' : { not: 'archived' } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return paths.map((p) => toPathSummary(p, user?.activePathId ?? null));
  }

  async getPrompt(userId: string, pathId: string): Promise<PathPromptResponse> {
    const path = await this.findOwned(userId, pathId);
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: { timezone: true, activePathId: true },
    });
    const prompt = buildPrompt(
      {
        subject: path.subject,
        goal: path.goal as Goal,
        level: path.level as Level,
        minutesPerDay: path.minutesPerDay,
        targetDate: dateToString(path.targetDate),
        notes: path.notes,
      },
      localDateString(user?.timezone ?? 'UTC'),
    );
    return {
      promptVersion: CURRENT_PROMPT_VERSION,
      prompt,
      path: toPathSummary(path, user?.activePathId ?? null),
    };
  }

  /**
   * The path view (LLD section 10.3). Four small queries plus progress, joined
   * in memory by `derivePathTree`.
   */
  async getTree(userId: string, pathId: string): Promise<PathTree> {
    const path = await this.findOwned(userId, pathId);
    const db = this.prisma.client;
    const [user, topics, subtopics, sections, questionCounts, sectionProgress, topicProgress] =
      await Promise.all([
        db.user.findUnique({ where: { id: userId }, select: { activePathId: true } }),
        db.topic.findMany({ where: { pathId }, select: { id: true, position: true, title: true } }),
        db.subtopic.findMany({
          where: { pathId },
          select: { id: true, topicId: true, position: true, title: true },
        }),
        db.section.findMany({
          where: { pathId },
          select: {
            id: true,
            subtopicId: true,
            topicId: true,
            position: true,
            pathOrder: true,
            title: true,
          },
        }),
        db.item.groupBy({
          by: ['sectionId'],
          where: { pathId, type: { not: 'note' } },
          _count: { _all: true },
        }),
        db.sectionProgress.findMany({
          where: { userId, pathId },
          select: { sectionId: true, completedAt: true, crowns: true },
        }),
        db.topicProgress.findMany({
          where: { userId, topic: { pathId } },
          select: { topicId: true, checkpointPassedAt: true },
        }),
      ]);
    const counts = new Map(questionCounts.map((c) => [c.sectionId, c._count._all]));
    return derivePathTree(
      toPathSummary(path, user?.activePathId ?? null),
      {
        topics,
        subtopics,
        sections: sections.map((x) => ({ ...x, questionCount: counts.get(x.id) ?? 0 })),
      },
      {
        sections: sectionProgress.map((p) => ({
          sectionId: p.sectionId,
          completed: p.completedAt !== null,
          crowns: p.crowns,
        })),
        topics: topicProgress.map((t) => ({
          topicId: t.topicId,
          checkpointPassed: t.checkpointPassedAt !== null,
        })),
      },
    );
  }

  /** Rename, archive or restore (LLD section 10.2). */
  async update(userId: string, pathId: string, patch: UpdatePathRequest): Promise<PathSummary> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const path = await tx.learningPath.findFirst({ where: { id: pathId, ownerId: userId } });
      if (!path) throw notFound();
      const data: { subject?: string; status?: PathStatus } = {};
      if (patch.subject !== undefined) data.subject = patch.subject;

      if (patch.status === 'archived' && path.status !== 'archived') {
        if (path.status === 'draft') {
          throw apiError(
            HttpStatus.CONFLICT,
            'PATH_IS_DRAFT',
            'A path that is not set up yet cannot be archived. Delete it instead.',
          );
        }
        data.status = 'archived';
        await tx.user.updateMany({
          where: { id: userId, activePathId: pathId },
          data: { activePathId: null },
        });
      } else if (patch.status === 'active' && path.status === 'archived') {
        const open = await tx.learningPath.count({
          where: { ownerId: userId, status: { not: 'archived' } },
        });
        if (open >= LEARNING_RULES.maxActivePathsPerUser) {
          throw apiError(
            HttpStatus.CONFLICT,
            PATH_ERROR_CODES.pathLimitReached,
            `You can have up to ${LEARNING_RULES.maxActivePathsPerUser} learning paths. Archive or delete one first.`,
          );
        }
        data.status = 'active';
      } else if (patch.status === 'active' && path.status === 'draft') {
        throw apiError(
          HttpStatus.CONFLICT,
          'PATH_IS_DRAFT',
          'Upload the roadmap CSV to make this path active.',
        );
      }

      const updated = await tx.learningPath.update({ where: { id: pathId }, data });
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { activePathId: true },
      });
      return toPathSummary(updated, user?.activePathId ?? null);
    });
  }

  /** Makes a path the one shown on the home screen. Archived paths can't be active. */
  async setActive(userId: string, pathId: string): Promise<void> {
    const path = await this.findOwned(userId, pathId);
    if (path.status === 'archived') {
      throw apiError(HttpStatus.CONFLICT, 'PATH_ARCHIVED', 'Restore this path first.');
    }
    await this.prisma.client.user.update({ where: { id: userId }, data: { activePathId: pathId } });
  }

  /** Deletes the path and everything under it (cascades); clears it as active. */
  async remove(userId: string, pathId: string): Promise<void> {
    const { count } = await this.prisma.client.learningPath.deleteMany({
      where: { id: pathId, ownerId: userId },
    });
    if (count === 0) throw notFound();
  }

  /**
   * Loads a path the caller owns. Other people's paths are 404, not 403, so
   * path ids can't be probed (LLD sections 10.1 and 12.2).
   */
  private async findOwned(userId: string, pathId: string): Promise<LearningPath> {
    const path = await this.prisma.client.learningPath.findFirst({
      where: { id: pathId, ownerId: userId },
    });
    if (!path) throw notFound();
    return path;
  }
}
