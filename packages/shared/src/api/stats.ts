// The learner's numbers for the top bar and the profile (LLD section 10.2, "/me").
import { z } from 'zod';
import { isoDateSchema } from './paths.js';

export interface MeStats {
  totalXp: number;
  /** XP on today's local date. */
  todayXp: number;
  dailyGoalXp: number;
  streak: {
    /** 0 when the last counted day is before yesterday, even before the nightly reset ran. */
    current: number;
    longest: number;
    freezes: number;
    todayCounted: boolean;
  };
  gems: number;
  /** Local date in the learner's time zone, so the client agrees with the server on "today". */
  today: string;
}

export interface ActivityDay {
  date: string;
  xp: number;
  goalMet: boolean;
}
export interface ActivityResponse {
  from: string;
  to: string;
  days: ActivityDay[];
}

/** At most a year and a bit, enough for a 53-week heat map. */
export const MAX_ACTIVITY_DAYS = 371;

export const activityQuerySchema = z
  .object({ from: isoDateSchema, to: isoDateSchema })
  .strict()
  .refine((q) => q.from <= q.to, { message: '"from" must not be after "to".', path: ['from'] });
export type ActivityQuery = z.infer<typeof activityQuerySchema>;
