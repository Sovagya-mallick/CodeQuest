import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { type Me, type UpdateMeRequest, updateMeRequestSchema } from '@codequest/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AccessTokenClaims } from '../auth/jwt.js';
import { UsersService } from './users.service.js';

@Controller('me')
@UseGuards(JwtAuthGuard)
export class MeController {
  constructor(private readonly users: UsersService) {}

  @Get()
  getMe(@CurrentUser() caller: AccessTokenClaims): Promise<Me> {
    return this.users.getMe(caller.sub);
  }

  @Patch()
  updateMe(
    @CurrentUser() caller: AccessTokenClaims,
    @Body(new ZodValidationPipe(updateMeRequestSchema)) body: UpdateMeRequest,
  ): Promise<Me> {
    return this.users.updateMe(caller.sub, body);
  }
}
