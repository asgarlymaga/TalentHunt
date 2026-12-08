import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { mockBackendInterceptor, resetMockBackend } from '../../core/api/mock-backend.interceptor';
import { seedMockDb } from '../../core/api/mock-db';
import { CandidatePipelineComponent } from './candidate-pipeline.component';

describe('CandidatePipelineComponent', () => {
  let fixture: ComponentFixture<CandidatePipelineComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const q = <T extends Element = HTMLElement>(sel: string, from: ParentNode = root()): T | null =>
    from.querySelector<T>(sel);
  const qa = <T extends Element = HTMLElement>(sel: string, from: ParentNode = root()): T[] =>
    Array.from(from.querySelectorAll<T>(sel));
  const cardEl = (id: string): HTMLElement =>
    q(`[data-testid="candidate-card-${id}"]`) as HTMLElement;

  async function render(jobId: string): Promise<void> {
    fixture = TestBed.createComponent(CandidatePipelineComponent);
    fixture.componentRef.setInput('id', jobId);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    resetMockBackend(seedMockDb(), 'emp_techcorp');
    await TestBed.configureTestingModule({
      imports: [CandidatePipelineComponent],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([mockBackendInterceptor]))],
    }).compileComponents();
  });

  it('loads the job header and shows three columns in stage order with counts', async () => {
    await render('job_1');

    expect(q('[data-testid="pipeline-job-title"]')?.textContent).toContain(
      'Senior Flutter Developer',
    );
    const columns = qa('[data-testid^="column-"]').map((c) => c.getAttribute('data-testid'));
    expect(columns).toEqual(['column-RightSwiped', 'column-Matched', 'column-Applied']);
    expect(q('[data-testid="count-RightSwiped"]')?.textContent?.trim()).toBe('2');
    expect(q('[data-testid="count-Matched"]')?.textContent?.trim()).toBe('1');
    expect(q('[data-testid="count-Applied"]')?.textContent?.trim()).toBe('2');
  });

  it('shows the anonymous label instead of a name', async () => {
    await render('job_1');
    const labels = qa('[data-testid="candidate-label"]').map((l) => l.textContent?.trim());
    expect(labels).toHaveLength(5);
    for (const label of labels) {
      expect(label).toMatch(/^Candidate #[A-Z0-9]{3}$/);
    }
  });

  async function expand(id: string): Promise<void> {
    q<HTMLButtonElement>('[data-testid="candidate-toggle"]', cardEl(id))!.click();
    await fixture.whenStable();
  }

  it('renders CV links in the Applied column with the correct Generated/Uploaded label', async () => {
    await render('job_1');

    // The source is visible at a glance; the link itself sits in the expanded details.
    expect(q('[data-testid="cv-source-badge"]', cardEl('cand_d42'))?.textContent?.trim()).toBe(
      'Generated',
    );
    expect(q('[data-testid="cv-source-badge"]', cardEl('cand_e18'))?.textContent?.trim()).toBe(
      'Uploaded',
    );
    expect(q('[data-testid="cv-link"]', cardEl('cand_d42'))).toBeNull();
    expect(q('[data-testid="candidate-toggle"]', cardEl('cand_d42'))?.textContent).toContain(
      'View full CV & breakdown',
    );
    expect(q('[data-testid="candidate-toggle"]', cardEl('cand_a3f'))?.textContent).toContain(
      'View skills breakdown',
    );

    await expand('cand_d42');
    await expand('cand_e18');
    await expand('cand_a3f');
    await expand('cand_c09');

    const generated = q<HTMLAnchorElement>('[data-testid="cv-link"]', cardEl('cand_d42'));
    expect(generated).not.toBeNull();
    expect(q('[data-testid="cv-source"]', generated!)?.textContent?.trim()).toBe('Generated');
    expect(generated!.textContent).toContain('Profile_Generated_CV.pdf');
    expect(generated!.textContent).toContain('Dec 5, 2026');
    expect(generated!.getAttribute('href')).toBe('/mock-cvs/generated-d42.pdf');
    expect(generated!.getAttribute('target')).toBe('_blank');
    expect(generated!.getAttribute('rel')).toContain('noopener');

    const uploaded = q<HTMLAnchorElement>('[data-testid="cv-link"]', cardEl('cand_e18'));
    expect(q('[data-testid="cv-source"]', uploaded!)?.textContent?.trim()).toBe('Uploaded');
    expect(uploaded!.textContent).toContain('E18_Resume_2026.pdf');
    expect(uploaded!.getAttribute('href')).toBe('/mock-cvs/uploaded-e18.pdf');

    // CV links live in the Applied column only.
    const applied = q('[data-testid="column-Applied"]')!;
    expect(qa('[data-testid="cv-link"]', applied)).toHaveLength(2);
    expect(qa('[data-testid="cv-link"]', q('[data-testid="column-RightSwiped"]')!)).toHaveLength(0);
    expect(qa('[data-testid="cv-link"]', q('[data-testid="column-Matched"]')!)).toHaveLength(0);
  });

  it('calculates and displays the skills overlap percentage with matched/missing chips', async () => {
    await render('job_1');

    // 3 of 4 required skills -> 75%
    const a3f = cardEl('cand_a3f');
    expect(q('[data-testid="skill-overlap"]', a3f)?.textContent?.trim()).toBe('75%');
    expect(qa('.chip-match', a3f).map((c) => c.textContent?.replace('✓', '').trim())).toEqual([
      'Flutter',
      'Dart',
      'Riverpod',
    ]);
    expect(qa('.chip-miss', a3f).map((c) => c.textContent?.replace('✕', '').trim())).toEqual([
      'REST API',
    ]);
    expect(q('[data-testid="compat-score"]', a3f)?.textContent?.trim()).toBe('92% match');

    // 2 of 4 -> 50%, all 4 -> 100%
    expect(q('[data-testid="skill-overlap"]', cardEl('cand_b71'))?.textContent?.trim()).toBe('50%');
    expect(q('[data-testid="skill-overlap"]', cardEl('cand_d42'))?.textContent?.trim()).toBe(
      '100%',
    );
    expect(qa('.chip-miss', cardEl('cand_d42'))).toHaveLength(0);
  });

  it('expands a card to show the full breakdown and collapses it again', async () => {
    await render('job_1');
    const a3f = cardEl('cand_a3f');
    const toggle = q<HTMLButtonElement>('[data-testid="candidate-toggle"]', a3f)!;
    expect(q('[data-testid="candidate-details"]', a3f)).toBeNull();

    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const details = q('[data-testid="candidate-details"]', a3f)!;
    expect(details.textContent).toContain('Has 3 of 4 required skills');
    expect(q('[data-testid="cv-pending-note"]', details)).not.toBeNull();

    toggle.click();
    await fixture.whenStable();
    expect(q('[data-testid="candidate-details"]', a3f)).toBeNull();
  });

  it('moves a card from Right-swiped to Matched when the employer clicks Interested', async () => {
    await render('job_1');
    const btn = q<HTMLButtonElement>('[data-testid="interested-button"]', cardEl('cand_a3f'))!;

    btn.click();
    await fixture.whenStable();

    expect(q('[data-testid="count-RightSwiped"]')?.textContent?.trim()).toBe('1');
    expect(q('[data-testid="count-Matched"]')?.textContent?.trim()).toBe('2');
    const moved = q(
      '[data-testid="candidate-card-cand_a3f"]',
      q('[data-testid="column-Matched"]')!,
    );
    expect(moved).not.toBeNull();
    expect(q('[data-testid="interested-button"]', moved!)?.textContent?.trim()).toBe(
      'Interested ✓',
    );
  });

  it('keeps keyboard focus on the moved card after Interested', async () => {
    await render('job_1');
    document.body.appendChild(root()); // focus() only works on attached elements
    try {
      const btn = q<HTMLButtonElement>('[data-testid="interested-button"]', cardEl('cand_a3f'))!;
      btn.focus();
      btn.click();
      await fixture.whenStable();

      const moved = q<HTMLButtonElement>(
        '[data-testid="candidate-card-cand_a3f"] [data-testid="interested-button"]',
        q('[data-testid="column-Matched"]')!,
      );
      expect(document.activeElement).toBe(moved);
    } finally {
      root().remove();
    }
  });

  it('shows an empty state for a job with no candidates', async () => {
    await render('job_3');
    expect(q('[data-testid="pipeline-empty"]')).not.toBeNull();
    expect(q('[data-testid="pipeline-board"]')).toBeNull();
  });

  it('shows an error with a retry button when the job cannot be loaded', async () => {
    await render('job_missing');
    expect(q('[data-testid="pipeline-error"]')?.textContent).toContain('Job not found');
    expect(q('[data-testid="pipeline-retry"]')).not.toBeNull();
  });
});
