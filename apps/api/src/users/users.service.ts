import { HttpStatus, Injectable } from '@nestjs/common';
import {
  AUTH_ERROR_CODES,
  type DailyGoalXp,
  type Me,
  type UpdateMeRequest,
} from '@codequest/shared';
import type { User } from '@codequest/db';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../database/prisma.service.js';

/** Time zone can change once a day, so moving the clock can't add streak days (LLD 6.7). */
const TIMEZONE_CHANGE_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** "HH:MM" <-> the Date Prisma uses for a `time` column (1970-01-01, UTC). */
export function timeToString(value: Date | null): string | null {
  return value ? value.toISOString().slice(11, 16) : null;
}
function stringToTime(value: string | null): Date | null {
  return value === null ? null : new Date(`1970-01-01T${value}:00.000Z`);
}

export function toMe(user: User): Me {
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    name: user.name,
    avatarUrl: user.avatarUrl,
    role: user.role === 'admin' ? 'admin' : 'learner',
    timezone: user.timezone,
    dailyGoalXp: user.dailyGoalXp as DailyGoalXp,
    reminderTime: timeToString(user.reminderTime),
    heartsEnabled: user.heartsEnabled,
    hasPassword: user.passwordHash !== null,
    activePathId: user.activePathId,
    createdAt: user.createdAt.toISOString(),
  };
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** An active (not deleted) user, or null. */
  async findActiveById(id: string): Promise<User | null> {
    return this.prisma.client.user.findFirst({ where: { id, deletedAt: null } });
  }

  async findActiveByEmail(email: string): Promise<User | null> {
    return this.prisma.client.user.findFirst({ where: { email, deletedAt: null } });
  }

  async getMe(id: string): Promise<Me> {
    const user = await this.findActiveById(id);
    if (!user) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Please sign in again.');
    return toMe(user);
  }

  async updateMe(id: string, patch: UpdateMeRequest): Promise<Me> {
    const user = await this.findActiveById(id);
    if (!user) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Please sign in again.');

    const data: Parameters<typeof this.prisma.client.user.update>[0]['data'] = {};
    if (patch.name !== undefined) data.name = patch.name;
    if (patch.dailyGoalXp !== undefined) data.dailyGoalXp = patch.dailyGoalXp;
    if (patch.heartsEnabled !== undefined) data.heartsEnabled = patch.heartsEnabled;
    if (patch.reminderTime !== undefined) data.reminderTime = stringToTime(patch.reminderTime);
    if (patch.timezone !== undefined && patch.timezone !== user.timezone) {
      const last = user.timezoneChangedAt?.getTime();
      if (last !== undefined && Date.now() - last < TIMEZONE_CHANGE_INTERVAL_MS) {
        throw apiError(
          HttpStatus.CONFLICT,
          AUTH_ERROR_CODES.timezoneChangeTooSoon,
          'You can change your time zone once a day.',
          { retryAt: new Date(last + TIMEZONE_CHANGE_INTERVAL_MS).toISOString() },
        );
      }
      data.timezone = patch.timezone;
      data.timezoneChangedAt = new Date();
    }

    const updated = await this.prisma.client.user.update({ where: { id }, data });
    return toMe(updated);
  }
}
