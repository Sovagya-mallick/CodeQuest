// Pip the fox's scripted lines (LLD section 13.5). Each moment has a few
// variants with {name}, {streak} and {xp} placeholders; pickPipLine never
// repeats the previous line for the same moment.

export const PIP_MOODS = [
  'idle',
  'happy',
  'cheer',
  'encourage',
  'worried',
  'sleep',
  'wave',
] as const;
export type PipMood = (typeof PIP_MOODS)[number];

export const PIP_LINES = {
  welcome: [
    'Hi, I’m Pip! Let’s learn something amazing together.',
    'Hey there! Ready for your first quest?',
  ],
  noPaths: [
    'You don’t have a learning path yet. Let’s make your first one!',
    'What do you want to learn? Tell me and we’ll build a path together.',
  ],
  draftPath: [
    'Your roadmap is waiting! Copy the prompt and let an AI write it.',
    'Almost there! Paste the prompt into your AI tool and bring back the CSV.',
  ],
  pathReady: [
    'Woohoo! Your path is ready. Your first lesson is unlocked!',
    'Your path is built. Let’s go!',
  ],
  pathStart: [
    'Here is your path! Tap the first lesson to begin.',
    'Every expert started with lesson one. Tap it!',
  ],
  streakAlive: [
    'Do a lesson today to keep your {streak}-day streak!',
    'Your {streak}-day streak is counting on you today!',
  ],
  streakSafe: [
    '{streak}-day streak! See you tomorrow.',
    'Nice, {name}! Today counts. {streak} days and going.',
  ],
  noStreak: [
    'Finish a lesson today to start a streak!',
    'One lesson a day builds a streak. Start today!',
  ],
  lessonComplete: [
    'Lesson complete! Keep going!',
    'Great job, {name}! +{xp} XP.',
    'You’re on a roll!',
  ],
  perfect: ['Perfect lesson! Every answer right on the first try!', 'Flawless, {name}! +{xp} XP.'],
  lessonFailed: [
    'Good effort! Score 70% or more to complete this lesson. Try again?',
    'Mistakes help you learn. Give it another go!',
  ],
  replay: ['Nice practice!', 'Practice makes perfect. +{xp} XP.'],
  crown: ['You earned a crown!', 'Another crown, {name}! Royal work.'],
  checkpointPassed: [
    'Checkpoint passed! The next unit is open.',
    'You beat the checkpoint! On to the next unit.',
  ],
  checkpointFailed: [
    'So close! Score 70% or more to pass the checkpoint.',
    'Almost! Review the unit and try again.',
  ],
  pathComplete: [
    'You finished the whole path! I am so proud of you!',
    'Path complete, {name}! What will you learn next?',
  ],
  wrongAnswer: ['Not quite, but now you know!', 'Close one! You’ll get it next time.'],
} as const;
export type PipMoment = keyof typeof PIP_LINES;

/** The mood that goes with each moment. */
export const PIP_MOMENT_MOOD: Record<PipMoment, PipMood> = {
  welcome: 'wave',
  noPaths: 'wave',
  draftPath: 'idle',
  pathReady: 'cheer',
  pathStart: 'happy',
  streakAlive: 'worried',
  streakSafe: 'happy',
  noStreak: 'sleep',
  lessonComplete: 'happy',
  perfect: 'cheer',
  lessonFailed: 'encourage',
  replay: 'happy',
  crown: 'cheer',
  checkpointPassed: 'cheer',
  checkpointFailed: 'encourage',
  pathComplete: 'cheer',
  wrongAnswer: 'encourage',
};

export interface PipVars {
  name?: string;
  streak?: number;
  xp?: number;
}

/** Fills {name}, {streak} and {xp}; a missing name reads as "friend". */
export function fillPipLine(line: string, vars: PipVars = {}): string {
  return line
    .replace(/\{name\}/g, vars.name?.trim() || 'friend')
    .replace(/\{streak\}/g, String(vars.streak ?? 0))
    .replace(/\{xp\}/g, String(vars.xp ?? 0));
}

/**
 * A random line for the moment, never the same as `previous` when the moment
 * has more than one. `random` is injectable for tests.
 */
export function pickPipLine(
  moment: PipMoment,
  vars: PipVars = {},
  previous?: string,
  random: () => number = Math.random,
): string {
  const lines: readonly string[] = PIP_LINES[moment];
  const filled = lines.map((l) => fillPipLine(l, vars));
  const choices = filled.length > 1 ? filled.filter((l) => l !== previous) : filled;
  return choices[Math.floor(random() * choices.length) % choices.length]!;
}
