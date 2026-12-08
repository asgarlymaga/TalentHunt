import { TestBed } from '@angular/core/testing';
import { JobCardPreview, JobCardPreviewData, salaryRangeLabel } from './job-card-preview';

const job: JobCardPreviewData = {
  title: 'Senior Flutter Developer',
  oneLinePitch: 'Build high-volume consumer swiping experiences.',
  requiredSkills: ['Flutter', 'Dart', 'Riverpod'],
  salaryMin: 120000,
  salaryMax: 150000,
  experienceLevel: 'Senior',
  workStyle: 'OnSite',
  companyName: 'TechCorp',
};

function render(data: JobCardPreviewData): HTMLElement {
  const fixture = TestBed.createComponent(JobCardPreview);
  fixture.componentRef.setInput('job', data);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const text = (root: HTMLElement, id: string) => root.querySelector(`[data-testid="${id}"]`)?.textContent?.trim();

describe('JobCardPreview', () => {
  it('renders the job exactly like the seeker card: company, title, pitch, skills, salary, level, work style', () => {
    const el = render(job);
    expect(text(el, 'preview-company')).toBe('TechCorp');
    expect(text(el, 'preview-title')).toBe('Senior Flutter Developer');
    expect(text(el, 'preview-pitch')).toBe('“Build high-volume consumer swiping experiences.”');
    const skills = Array.from(el.querySelectorAll('[data-testid="preview-skill"]')).map((s) => s.textContent?.trim());
    expect(skills).toEqual(['Flutter', 'Dart', 'Riverpod']);
    expect(text(el, 'preview-salary')).toBe('$120k – $150k');
    expect(text(el, 'preview-experience')).toBe('Senior');
    expect(text(el, 'preview-workstyle')).toBe('On-site');
  });

  it('shows placeholders while the form is still empty', () => {
    const el = render({
      ...job,
      title: '',
      oneLinePitch: '  ',
      requiredSkills: [],
      salaryMin: null,
      salaryMax: null,
      companyName: null,
    });
    expect(text(el, 'preview-company')).toBe('Your company');
    expect(text(el, 'preview-title')).toBe('Job title');
    expect(el.querySelectorAll('[data-testid="preview-skill"]').length).toBe(0);
    expect(text(el, 'preview-salary')).toBe('Salary not set');
  });

  it('formats partial salary ranges', () => {
    expect(salaryRangeLabel(95500, null)).toBe('From $95.5k');
    expect(salaryRangeLabel(null, 80000)).toBe('Up to $80k');
  });
});
