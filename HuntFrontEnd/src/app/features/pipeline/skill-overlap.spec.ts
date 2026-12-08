import { formatSalary, scorePercent, skillOverlapPercent } from '../../core/utils/skill-overlap';

describe('skill-overlap utils', () => {
  describe('skillOverlapPercent', () => {
    it('returns the share of required skills the candidate has, rounded to a whole percent', () => {
      expect(
        skillOverlapPercent({
          matchedSkills: ['Flutter', 'Dart', 'Riverpod'],
          missingSkills: ['REST API'],
        }),
      ).toBe(75);
      expect(
        skillOverlapPercent({
          matchedSkills: ['Flutter', 'Dart'],
          missingSkills: ['Riverpod', 'REST API'],
        }),
      ).toBe(50);
      expect(skillOverlapPercent({ matchedSkills: ['A'], missingSkills: ['B', 'C'] })).toBe(33);
      expect(skillOverlapPercent({ matchedSkills: ['A', 'B'], missingSkills: ['C'] })).toBe(67);
    });

    it('is 100 when nothing is missing and 0 when nothing matches', () => {
      expect(skillOverlapPercent({ matchedSkills: ['A', 'B'], missingSkills: [] })).toBe(100);
      expect(skillOverlapPercent({ matchedSkills: [], missingSkills: ['A', 'B'] })).toBe(0);
    });

    it('is 0 (not NaN) when the job lists no required skills', () => {
      expect(skillOverlapPercent({ matchedSkills: [], missingSkills: [] })).toBe(0);
    });
  });

  describe('scorePercent', () => {
    it('turns a 0..1 score into a whole percentage', () => {
      expect(scorePercent(0.92)).toBe(92);
      expect(scorePercent(0.745)).toBe(75);
      expect(scorePercent(1)).toBe(100);
    });

    it('clamps out-of-range scores', () => {
      expect(scorePercent(-0.2)).toBe(0);
      expect(scorePercent(1.4)).toBe(100);
    });
  });

  describe('formatSalary', () => {
    it('renders thousands compactly', () => {
      expect(formatSalary(120000)).toBe('$120k');
      expect(formatSalary(92500)).toBe('$92.5k');
      expect(formatSalary(800)).toBe('$800');
    });
  });
});
