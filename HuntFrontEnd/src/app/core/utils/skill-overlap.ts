import { CandidateCard } from '../models';

/**
 * Share of the job's required skills the candidate has, as a whole percentage (0-100).
 * Recruiters read this before anything else on a card, so it is computed in one place
 * and unit-tested rather than re-derived in templates.
 */
export function skillOverlapPercent(card: Pick<CandidateCard, 'matchedSkills' | 'missingSkills'>): number {
  const total = card.matchedSkills.length + card.missingSkills.length;
  if (total === 0) {
    return 0;
  }
  return Math.round((card.matchedSkills.length / total) * 100);
}

/** Compatibility score (0..1) rendered as a whole percentage. */
export function scorePercent(score: number): number {
  return Math.round(Math.min(Math.max(score, 0), 1) * 100);
}

/** Salary rendered compactly for cards, e.g. 120000 -> "$120k". */
export function formatSalary(value: number): string {
  if (value >= 1000) {
    const k = value / 1000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `$${value}`;
}
