// Request and response schemas for /auth and /me (LLD sections 10.2 and 12.1).
// The API validates requests with these; the web app uses the same schemas for
// its forms and the inferred types for responses.
import { z } from 'zod';
import { isCommonPassword } from '../common-passwords.js';
import { DAILY_GOALS_XP, type DailyGoalXp } from '../constants.js';
import { isValidTimeZone } from '../timezone.js';

export const PASSWORD_RULES = { minLength: 8, maxLength: 128 } as const;
export const NAME_MAX_LENGTH = 80;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Use 254 characters or fewer.')
  .pipe(z.email('Enter a valid email address.'));

/** A new password: length rules and not a very common password. */
export const newPasswordSchema = z
  .string()
  .min(PASSWORD_RULES.minLength, `Use at least ${PASSWORD_RULES.minLength} characters.`)
  .max(PASSWORD_RULES.maxLength, `Use ${PASSWORD_RULES.maxLength} characters or fewer.`)
  .refine((p) => !isCommonPassword(p), 'This password is too common. Choose another one.');

export const nameSchema = z
  .string()
  .trim()
  .min(1, 'Enter your name.')
  .max(NAME_MAX_LENGTH, `Use ${NAME_MAX_LENGTH} characters or fewer.`);

export const timezoneSchema = z.string().refine(isValidTimeZone, 'Unknown time zone.');

export const signupRequestSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
  name: nameSchema,
  timezone: timezoneSchema,
});
export type SignupRequest = z.infer<typeof signupRequestSchema>;

export const loginRequestSchema = z.object({
  email: emailSchema,
  // Not checked against the new-password rules: old passwords stay valid.
  password: z.string().min(1, 'Enter your password.').max(PASSWORD_RULES.maxLength),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const verifyEmailRequestSchema = z.object({ token: z.string().min(1).max(200) });
export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;

export const forgotPasswordRequestSchema = z.object({ email: emailSchema });
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

export const resetPasswordRequestSchema = z.object({
  token: z.string().min(1).max(200),
  newPassword: newPasswordSchema,
});
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

/** "HH:MM" in 24-hour time. */
export const localTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour) time.');

export const updateMeRequestSchema = z
  .object({
    name: nameSchema,
    timezone: timezoneSchema,
    dailyGoalXp: z
      .number()
      .int()
      .refine((v): v is DailyGoalXp => (DAILY_GOALS_XP as readonly number[]).includes(v), {
        message: `Choose one of ${DAILY_GOALS_XP.join(', ')}.`,
      }),
    reminderTime: localTimeSchema.nullable(),
    heartsEnabled: z.boolean(),
  })
  .partial()
  .strict();
export type UpdateMeRequest = z.infer<typeof updateMeRequestSchema>;

/** The signed-in learner's profile and settings (`GET /me`). */
export interface Me {
  id: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string | null;
  role: 'learner' | 'admin';
  timezone: string;
  dailyGoalXp: DailyGoalXp;
  /** "HH:MM" local time, or null for no reminder. */
  reminderTime: string | null;
  heartsEnabled: boolean;
  /** False for Google-only accounts (no password set). */
  hasPassword: boolean;
  /** The path the home screen shows, or null. */
  activePathId: string | null;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: Me;
}

export interface RefreshResponse {
  accessToken: string;
}

/** Error body returned by every API error (LLD section 10.1). */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

/** Error codes the auth endpoints return, besides the generic ones. */
export const AUTH_ERROR_CODES = {
  invalidCredentials: 'INVALID_CREDENTIALS',
  emailInUse: 'EMAIL_IN_USE',
  invalidToken: 'INVALID_TOKEN',
  timezoneChangeTooSoon: 'TIMEZONE_CHANGE_TOO_SOON',
} as const;
