import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { mockBackendInterceptor, resetMockBackend } from '../../core/api/mock-backend.interceptor';
import { MockDbState, seedMockDb } from '../../core/api/mock-db';
import { JobListComponent } from './job-list.component';

describe('JobListComponent', () => {
  let db: MockDbState;

  beforeEach(async () => {
    db = seedMockDb();
    resetMockBackend(db, 'emp_techcorp');
    await TestBed.configureTestingModule({
      imports: [JobListComponent],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([mockBackendInterceptor]))],
    }).compileComponents();
  });

  async function render(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(JobListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the employer jobs with status, salary, candidate count and actions', async () => {
    const el = await render();
    const rows = Array.from(el.querySelectorAll<HTMLElement>('[data-testid="job-row"]'));
    expect(rows.length).toBe(3);

    const job1 = rows.find((r) => r.dataset['jobId'] === 'job_1')!;
    expect(job1.querySelector('[data-testid="job-status"]')?.textContent?.trim()).toBe('Active');
    expect(job1.querySelector('[data-testid="job-salary"]')?.textContent?.trim()).toBe('$120k – $150k');
    expect(job1.querySelector('[data-testid="job-candidate-count"]')?.textContent).toContain('5');
    expect(job1.querySelector('[data-testid="job-candidates"]')?.getAttribute('href')).toBe('/jobs/job_1/candidates');
    expect(job1.querySelector('[data-testid="job-edit"]')?.getAttribute('href')).toBe('/jobs/job_1/edit');

    const job3 = rows.find((r) => r.dataset['jobId'] === 'job_3')!;
    expect(job3.querySelector('[data-testid="job-status"]')?.classList).toContain('badge-draft');
    expect(el.querySelector('[data-testid="post-job"]')?.getAttribute('href')).toBe('/jobs/new');
  });

  it('shows an empty state when the employer has no jobs', async () => {
    db.jobs['emp_techcorp'] = [];
    const el = await render();
    expect(el.querySelector('[data-testid="jobs-empty"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="job-row"]')).toBeNull();
  });

  it('shows an error with retry when the request fails', async () => {
    resetMockBackend(db, null);
    const el = await render();
    expect(el.querySelector('[data-testid="jobs-error"]')?.textContent).toContain('Sign in to continue.');
  });
});
