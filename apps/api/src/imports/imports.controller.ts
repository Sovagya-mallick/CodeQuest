import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { ConfirmImportResponse, FixPromptResponse, ImportResponse } from '@codequest/shared';
import { CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AccessTokenClaims } from '../auth/jwt.js';
import { apiError } from '../common/api-error.js';
import { UuidPipe } from '../common/uuid.pipe.js';
import { ImportsService } from './imports.service.js';

@Controller('imports')
@UseGuards(JwtAuthGuard)
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  /**
   * The file (or pasted text) is the request body, sent as `text/csv`; the
   * body parser for that type is limited to 5 MB (configure-app.ts).
   */
  @Post()
  create(
    @CurrentUser() caller: AccessTokenClaims,
    @Query('pathId', new UuidPipe('Learning path')) pathId: string,
    @Query('fileName') fileName: string | undefined,
    @Body() body: unknown,
  ): Promise<ImportResponse> {
    if (!Buffer.isBuffer(body)) {
      throw apiError(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'UNSUPPORTED_MEDIA_TYPE',
        'Send the file as the request body with Content-Type: text/csv.',
      );
    }
    return this.imports.create(
      caller.sub,
      pathId,
      body,
      typeof fileName === 'string' ? fileName : undefined,
    );
  }

  @Get(':id')
  get(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Import')) id: string,
  ): Promise<ImportResponse> {
    return this.imports.get(caller.sub, id);
  }

  @Get(':id/fix-prompt')
  async fixPrompt(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Import')) id: string,
  ): Promise<FixPromptResponse> {
    return { prompt: await this.imports.fixPrompt(caller.sub, id) };
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  confirm(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Import')) id: string,
  ): Promise<ConfirmImportResponse> {
    return this.imports.confirm(caller.sub, id);
  }

  @Post(':id/discard')
  @HttpCode(HttpStatus.OK)
  discard(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id', new UuidPipe('Import')) id: string,
  ): Promise<ImportResponse> {
    return this.imports.discard(caller.sub, id);
  }
}
