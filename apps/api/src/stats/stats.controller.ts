import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  type ActivityQuery,
  activityQuerySchema,
  type ActivityResponse,
  type MeStats,
} from '@codequest/shared';
import { CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AccessTokenClaims } from '../auth/jwt.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { StatsService } from './stats.service.js';

@Controller('me')
@UseGuards(JwtAuthGuard)
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  /** XP, today's progress towards the daily goal and the streak, for the top bar. */
  @Get('stats')
  getStats(@CurrentUser() caller: AccessTokenClaims): Promise<MeStats> {
    return this.stats.getStats(caller.sub);
  }

  /** Daily XP per local date (only days with XP), for the profile heat map. */
  @Get('activity')
  getActivity(
    @CurrentUser() caller: AccessTokenClaims,
    @Query(new ZodValidationPipe(activityQuerySchema)) query: ActivityQuery,
  ): Promise<ActivityResponse> {
    return this.stats.getActivity(caller.sub, query);
  }
}
