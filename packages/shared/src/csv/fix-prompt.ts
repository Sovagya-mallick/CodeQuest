// The fix-it prompt (LLD section 4.4): the learner pastes it into the same AI
// chat to get a corrected file.
import type { ImportIssue } from './types.js';

const MAX_LISTED = 30;

export function buildFixPrompt(issues: readonly ImportIssue[], totalErrors?: number): string {
  const errors = issues.filter((i) => i.level === 'error');
  const listed = errors.slice(0, MAX_LISTED);
  const total = Math.max(totalErrors ?? errors.length, errors.length);
  const lines = listed.map((i) => `- ${i.row ? `Row ${i.row}: ` : ''}${i.message}`);
  if (total > listed.length) {
    lines.push(`- …and ${total - listed.length} more rows with the same kinds of problems.`);
  }
  return `The CSV you created has problems. Please fix ONLY these rows and output the COMPLETE
corrected CSV again (same header, all rows), with no other text and no code fences.
Row numbers count the header as row 1.

${lines.join('\n')}
`;
}
