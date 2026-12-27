import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  type OnboardingInput,
  onboardingRequestSchema,
  type OnboardingResponse,
  type PathPromptResponse,
  type PathSummary,
} from '@codequest/shared';
import { CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AccessTokenClaims } from '../auth/jwt.js';
import { UuidPipe } from '../common/uuid.pipe.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PathsService } from './paths.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class PathsController {
  constructor(private readonly paths: PathsService) {}

  @Post('onboarding')
  createFromOnboarding(
    @CurrentUser() caller: AccessTokenClaims,
    @Body(new ZodValidationPipe(onboardingRequestSchema)) body: OnboardingInput,
  ): Promise<OnboardingResponse> {
    return this.paths.createFromOnboarding(caller.sub, body);
  }

  @Get('paths')
  async list(@CurrentUser() caller: AccessTokenClaims): Promise<{ items: PathSummary[] }> {
    return { items: await this.paths.list(caller.sub) };
  }

  @Get('paths/:id/prompt')
  getPrompt(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Learning path')) id: string,
  ): Promise<PathPromptResponse> {
    return this.paths.getPrompt(caller.sub, id);
  }

  @Delete('paths/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Learning path')) id: string,
  ): Promise<void> {
    return this.paths.remove(caller.sub, id);
  }
}
