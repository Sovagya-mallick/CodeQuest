import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ApiEnv } from '@codequest/shared';
import { API_ENV } from '../config/env.js';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Sends transactional email through Resend's HTTP API. Without RESEND_API_KEY
 * (allowed outside production only), the message is written to the log so
 * links can be opened during local development.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  async send(message: EmailMessage): Promise<void> {
    if (!this.env.RESEND_API_KEY) {
      this.logger.warn(
        `[dev email, not sent] to=${message.to} subject="${message.subject}"\n${message.text}`,
      );
      return;
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: this.env.EMAIL_FROM, ...message, to: [message.to] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      // The response body can echo the address; log the status only.
      throw new Error(`Email provider returned HTTP ${res.status}`);
    }
  }
}
