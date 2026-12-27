import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  buildFixPrompt,
  type ConfirmImportResponse,
  countTree,
  CURRENT_PROMPT_VERSION,
  IMPORT_ERROR_CODES,
  IMPORT_REVIEW_TTL_MS,
  type ImportIssue,
  type ImportPreview,
  type ImportResponse,
  type ImportStatus,
  matchKeySource,
  MAX_STORED_ISSUES,
  type ParsedTree,
  processCsv,
  sanitizeFileName,
} from '@codequest/shared';
import { type Import, Prisma } from '@codequest/db';
import { createHash } from 'node:crypto';
import { apiError } from '../common/api-error.js';
import { uuid7 } from '../common/uuid7.js';
import { PrismaService } from '../database/prisma.service.js';
import { RATE_LIMITS, RateLimitService } from '../rate-limit/rate-limit.service.js';

const notFound = (what = 'Import') =>
  apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} not found.`);
const BATCH = 1_000;

export function toImportResponse(row: Import): ImportResponse {
  return {
    id: row.id,
    pathId: row.pathId,
    status: row.status as ImportStatus,
    fileName: row.fileName,
    sizeBytes: row.sizeBytes,
    promptVersion: row.promptVersion,
    rowCount: row.rowCount,
    errorCount: row.errorCount,
    warningCount: row.warningCount,
    issues: (row.issues as unknown as ImportIssue[] | null) ?? [],
    preview: (row.preview as unknown as ImportPreview | null) ?? null,
    createdAt: row.createdAt.toISOString(),
    expiresAt:
      row.status === 'ready_for_review'
        ? new Date(row.createdAt.getTime() + IMPORT_REVIEW_TTL_MS).toISOString()
        : null,
  };
}

/** Decodes strict UTF-8 (a BOM is fine). Returns null for other encodings or binary data. */
export function decodeUploadText(bytes: Buffer): string | null {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
  return text.includes('\u0000') ? null : text;
}

/**
 * CSV import (LLD section 5). The MVP processes every upload inline (5,000
 * rows parse in well under a second) and keeps the normalized tree in
 * `imports.parsed` until it is confirmed; the raw file is not stored.
 */
@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimit: RateLimitService,
  ) {}

  async create(
    userId: string,
    pathId: string,
    body: Buffer,
    fileName: string | undefined,
  ): Promise<ImportResponse> {
    const path = await this.prisma.client.learningPath.findFirst({
      where: { id: pathId, ownerId: userId },
    });
    if (!path) throw notFound('Learning path');
    if (path.status !== 'draft') {
      throw apiError(
        HttpStatus.CONFLICT,
        IMPORT_ERROR_CODES.pathHasContent,
        'This path already has its roadmap. Updating it with a new file comes in a later version.',
      );
    }
    if (body.length === 0) {
      throw apiError(HttpStatus.BAD_REQUEST, IMPORT_ERROR_CODES.uploadEmpty, 'The file is empty.');
    }
    const text = decodeUploadText(body);
    if (text === null) {
      throw apiError(
        HttpStatus.BAD_REQUEST,
        IMPORT_ERROR_CODES.uploadNotText,
        'This is not a UTF-8 text file. Save it as "CSV UTF-8", or paste the text instead.',
      );
    }
    await this.rateLimit.hit(RATE_LIMITS.importsPerUser, userId);

    const started = performance.now();
    const result = processCsv(text, { minutesPerDay: path.minutesPerDay });
    this.logger.log(
      `Processed import: ${result.rowCount} rows, ${result.errorCount} errors, ${result.warningCount} warnings in ${Math.round(performance.now() - started)} ms`,
    );

    const row = await this.prisma.client.import.create({
      data: {
        userId,
        pathId,
        fileName: sanitizeFileName(fileName),
        sizeBytes: body.length,
        promptVersion: CURRENT_PROMPT_VERSION,
        status: result.valid ? 'ready_for_review' : 'failed',
        rowCount: result.rowCount,
        errorCount: result.errorCount,
        warningCount: result.warningCount,
        issues: result.issues.slice(0, MAX_STORED_ISSUES) as unknown as Prisma.InputJsonValue,
        preview: result.preview
          ? (result.preview as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        parsed: result.tree ? (result.tree as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
        processedAt: new Date(),
      },
    });
    return toImportResponse(row);
  }

  async get(userId: string, id: string): Promise<ImportResponse> {
    return toImportResponse(await this.findOwned(userId, id));
  }

  async fixPrompt(userId: string, id: string): Promise<string> {
    const row = await this.findOwned(userId, id);
    if (row.errorCount === 0) {
      throw apiError(
        HttpStatus.CONFLICT,
        IMPORT_ERROR_CODES.importNotReady,
        'This file has no errors to fix.',
      );
    }
    return buildFixPrompt((row.issues as unknown as ImportIssue[] | null) ?? [], row.errorCount);
  }

  async discard(userId: string, id: string): Promise<ImportResponse> {
    const row = await this.findOwned(userId, id);
    if (row.status !== 'ready_for_review' && row.status !== 'failed') return toImportResponse(row);
    const updated = await this.prisma.client.import.update({
      where: { id },
      data: { status: 'discarded', parsed: Prisma.DbNull },
    });
    return toImportResponse(updated);
  }

  /**
   * Builds the path from a ready import, in one transaction (LLD section 5.5).
   * Confirming twice returns the same result.
   */
  async confirm(userId: string, id: string): Promise<ConfirmImportResponse> {
    const row = await this.findOwned(userId, id);
    if (row.status === 'confirmed') return { pathId: row.pathId };
    if (row.status !== 'ready_for_review') {
      throw apiError(
        HttpStatus.CONFLICT,
        IMPORT_ERROR_CODES.importNotReady,
        row.status === 'failed'
          ? 'This file has errors. Fix them and upload it again.'
          : 'This file can no longer be used. Upload it again.',
      );
    }
    if (Date.now() - row.createdAt.getTime() > IMPORT_REVIEW_TTL_MS) {
      await this.prisma.client.import.update({
        where: { id },
        data: { status: 'expired', parsed: Prisma.DbNull },
      });
      throw apiError(
        HttpStatus.CONFLICT,
        IMPORT_ERROR_CODES.importExpired,
        'This preview is older than 24 hours. Upload the file again.',
      );
    }

    return this.prisma.client.$transaction(
      async (tx) => {
        // Lock order: the path first, then the import. Every confirm for a path
        // queues on the path row, so two confirms (even of different imports of
        // the same path) can't deadlock or build the path twice.
        await tx.$queryRaw`SELECT id FROM learning_paths WHERE id = ${row.pathId}::uuid FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM imports WHERE id = ${id}::uuid FOR UPDATE`;
        const current = await tx.import.findUniqueOrThrow({ where: { id } });
        if (current.status === 'confirmed') return { pathId: current.pathId };
        if (current.status !== 'ready_for_review' || !current.parsed) {
          throw apiError(
            HttpStatus.CONFLICT,
            IMPORT_ERROR_CODES.importNotReady,
            'Upload the file again.',
          );
        }
        const path = await tx.learningPath.findUniqueOrThrow({ where: { id: current.pathId } });
        if (path.status !== 'draft' || path.topicCount > 0) {
          throw apiError(
            HttpStatus.CONFLICT,
            IMPORT_ERROR_CODES.pathHasContent,
            'This path already has its roadmap.',
          );
        }

        const tree = current.parsed as unknown as ParsedTree;
        const firstSectionId = await insertTree(tx, path.id, tree);
        const counts = countTree(tree);

        await tx.learningPath.update({
          where: { id: path.id },
          data: {
            status: 'active',
            version: { increment: 1 },
            topicCount: counts.topics,
            sectionCount: counts.sections,
            questionCount: counts.questions,
          },
        });
        if (firstSectionId) {
          await tx.sectionProgress.create({
            data: { userId, sectionId: firstSectionId, pathId: path.id },
          });
        }
        await tx.import.update({
          where: { id },
          data: { status: 'confirmed', confirmedAt: new Date(), parsed: Prisma.DbNull },
        });
        await tx.import.updateMany({
          where: { pathId: path.id, status: 'ready_for_review', id: { not: id } },
          data: { status: 'discarded', parsed: Prisma.DbNull },
        });
        await tx.user.updateMany({
          where: { id: userId, activePathId: null },
          data: { activePathId: path.id },
        });
        return { pathId: path.id };
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  }

  private async findOwned(userId: string, id: string): Promise<Import> {
    const row = await this.prisma.client.import.findFirst({ where: { id, userId } });
    if (!row) throw notFound();
    return row;
  }
}

type Tx = Prisma.TransactionClient;

/** Inserts topics → subtopics → sections → items in batches; returns the first section's id. */
async function insertTree(tx: Tx, pathId: string, tree: ParsedTree): Promise<string | null> {
  const topics: Prisma.TopicCreateManyInput[] = [];
  const subtopics: Prisma.SubtopicCreateManyInput[] = [];
  const sections: Prisma.SectionCreateManyInput[] = [];
  const items: Prisma.ItemCreateManyInput[] = [];
  let pathOrder = 0;

  tree.topics.forEach((t, ti) => {
    const topicId = uuid7();
    topics.push({ id: topicId, pathId, position: ti + 1, title: t.title });
    t.subtopics.forEach((s, si) => {
      const subtopicId = uuid7();
      subtopics.push({ id: subtopicId, topicId, pathId, position: si + 1, title: s.title });
      s.sections.forEach((x, xi) => {
        const sectionId = uuid7();
        sections.push({
          id: sectionId,
          subtopicId,
          topicId,
          pathId,
          position: xi + 1,
          pathOrder: ++pathOrder,
          title: x.title,
        });
        x.items.forEach((item, ii) => {
          items.push({
            id: uuid7(),
            sectionId,
            pathId,
            position: ii + 1,
            type: item.type,
            question: item.question,
            options: item.options ?? Prisma.DbNull,
            answer: item.answer,
            explanation: item.explanation,
            difficulty: item.difficulty,
            matchKey: createHash('sha256')
              .update(matchKeySource(t.title, s.title, x.title, item.question))
              .digest('hex'),
            sourceRow: item.sourceRow,
          });
        });
      });
    });
  });

  for (const [model, rows] of [
    ['topic', topics],
    ['subtopic', subtopics],
    ['section', sections],
    ['item', items],
  ] as const) {
    for (let i = 0; i < rows.length; i += BATCH) {
      const data = rows.slice(i, i + BATCH);
      if (model === 'topic')
        await tx.topic.createMany({ data: data as Prisma.TopicCreateManyInput[] });
      if (model === 'subtopic')
        await tx.subtopic.createMany({ data: data as Prisma.SubtopicCreateManyInput[] });
      if (model === 'section')
        await tx.section.createMany({ data: data as Prisma.SectionCreateManyInput[] });
      if (model === 'item')
        await tx.item.createMany({ data: data as Prisma.ItemCreateManyInput[] });
    }
  }
  return sections[0]?.id ?? null;
}
