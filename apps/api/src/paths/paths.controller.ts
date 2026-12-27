import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  type Me,
  type OnboardingInput,
  onboardingRequestSchema,
  type OnboardingResponse,
  type PathPromptResponse,
  type PathSummary,
  type PathTree,
  type SetActivePathRequest,
  setActivePathRequestSchema,
  type UpdatePathRequest,
  updatePathRequestSchema,
} from '@codequest/shared';
import { CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AccessTokenClaims } from '../auth/jwt.js';
import { UuidPipe } from '../common/uuid.pipe.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { UsersService } from '../users/users.service.js';
import { PathsService } from './paths.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class PathsController {
  constructor(
    private readonly paths: PathsService,
    private readonly users: UsersService,
  ) {}

  @Post('onboarding')
  createFromOnboarding(
    @CurrentUser() caller: AccessTokenClaims,
    @Body(new ZodValidationPipe(onboardingRequestSchema)) body: OnboardingInput,
  ): Promise<OnboardingResponse> {
    return this.paths.createFromOnboarding(caller.sub, body);
  }

  /** `?archived=true` lists archived paths instead. */
  @Get('paths')
  async list(
    @CurrentUser() caller: AccessTokenClaims,
    @Query('archived') archived?: string,
  ): Promise<{ items: PathSummary[] }> {
    return { items: await this.paths.list(caller.sub, archived === 'true') };
  }

  @Get('paths/:id')
  getTree(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Learning path')) id: string,
  ): Promise<PathTree> {
    return this.paths.getTree(caller.sub, id);
  }

  @Patch('paths/:id')
  update(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Learning path')) id: string,
    @Body(new ZodValidationPipe(updatePathRequestSchema)) body: UpdatePathRequest,
  ): Promise<PathSummary> {
    return this.paths.update(caller.sub, id, body);
  }

  @Post('me/active-path')
  @HttpCode(HttpStatus.OK)
  async setActive(
    @CurrentUser() caller: AccessTokenClaims,
    @Body(new ZodValidationPipe(setActivePathRequestSchema)) body: SetActivePathRequest,
  ): Promise<Me> {
    await this.paths.setActive(caller.sub, body.pathId.toLowerCase());
    return this.users.getMe(caller.sub);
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
