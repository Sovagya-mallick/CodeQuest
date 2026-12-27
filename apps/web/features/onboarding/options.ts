import type { Goal, Level, MinutesPerDay } from '@codequest/shared';

export const GOAL_OPTIONS: ReadonlyArray<{ value: Goal; label: string; description: string }> = [
  {
    value: 'exam',
    label: 'Pass an exam',
    description: 'School, university or certification exams',
  },
  { value: 'interview', label: 'Crack an interview', description: 'Technical or job interviews' },
  { value: 'job', label: 'Grow at work', description: 'Skills for your current or next job' },
  { value: 'school', label: 'Keep up in class', description: 'Follow along with a course' },
  { value: 'hobby', label: 'Just curious', description: 'Learn something for fun' },
  { value: 'other', label: 'Something else', description: 'Any other reason' },
];

export const LEVEL_OPTIONS: ReadonlyArray<{ value: Level; label: string; description: string }> = [
  { value: 'beginner', label: 'Beginner', description: 'I am new to this subject' },
  { value: 'intermediate', label: 'Intermediate', description: 'I know the basics' },
  { value: 'advanced', label: 'Advanced', description: 'I want to go deep' },
];

export const MINUTES_LABELS: Record<MinutesPerDay, string> = {
  5: '5 min · Casual',
  10: '10 min · Regular',
  15: '15 min · Serious',
  20: '20 min · Intense',
  30: '30 min · Insane',
};
