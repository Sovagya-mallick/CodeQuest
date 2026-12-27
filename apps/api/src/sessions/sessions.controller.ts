import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  type AnswerRequest,
  answerRequestSchema,
  type AnswerResult,
  type CompletionResult,
  type SessionState,
} from '@codequest/shared';
import { CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AccessTokenClaims } from '../auth/jwt.js';
import { UuidPipe } from '../common/uuid.pipe.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SessionsService } from './sessions.service.js';

/** Lesson and checkpoint sessions (LLD section 10.2, "Sessions"). */
@Controller()
@UseGuards(JwtAuthGuard)
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Post('sections/:id/sessions')
  startLesson(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Lesson')) sectionId: string,
  ): Promise<SessionState> {
    return this.sessions.startLesson(caller.sub, sectionId);
  }

  @Post('topics/:id/checkpoint-sessions')
  startCheckpoint(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Checkpoint')) topicId: string,
  ): Promise<SessionState> {
    return this.sessions.startCheckpoint(caller.sub, topicId);
  }

  @Get('sessions/:id')
  get(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Session')) id: string,
  ): Promise<SessionState> {
    return this.sessions.get(caller.sub, id);
  }

  @Post('sessions/:id/answers')
  @HttpCode(HttpStatus.OK)
  answer(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Session')) id: string,
    @Body(new ZodValidationPipe(answerRequestSchema)) body: AnswerRequest,
  ): Promise<AnswerResult> {
    return this.sessions.answer(caller.sub, id, body);
  }

  @Post('sessions/:id/complete')
  @HttpCode(HttpStatus.OK)
  complete(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Session')) id: string,
  ): Promise<CompletionResult> {
    return this.sessions.complete(caller.sub, id);
  }

  @Post('sessions/:id/abandon')
  @HttpCode(HttpStatus.NO_CONTENT)
  abandon(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Session')) id: string,
  ): Promise<void> {
    return this.sessions.abandon(caller.sub, id);
  }
}
