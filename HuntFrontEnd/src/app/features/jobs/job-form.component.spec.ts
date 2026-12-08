import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { mockBackendInterceptor, resetMockBackend } from '../../core/api/mock-backend.interceptor';
import { MockDbState, seedMockDb } from '../../core/api/mock-db';
import { ToastService } from '../../core/services/toast.service';
import { JobFormComponent } from './job-form.component';

describe('JobFormComponent', () => {
  let fixture: ComponentFixture<JobFormComponent>;
  let el: HTMLElement;
  let db: MockDbState;
  let router: Router;

  beforeEach(async () => {
    db = seedMockDb();
    resetMockBackend(db, 'emp_techcorp');
    await TestBed.configureTestingModule({
      imports: [JobFormComponent],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([mockBackendInterceptor]))],
    }).compileComponents();
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  async function create(id?: string): Promise<void> {
    fixture = TestBed.createComponent(JobFormComponent);
    if (id) fixture.componentRef.setInput('id', id);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
  }

  const q = <T extends HTMLElement>(id: string) => el.querySelector<T>(`[data-testid="${id}"]`);
  const submitButton = () => q<HTMLButtonElement>('job-submit')!;

  async function fill(id: string, value: string, eventName: 'input' | 'change' = 'input'): Promise<void> {
    const field = q<HTMLInputElement | HTMLSelectElement>(id)!;
    field.value = value;
    field.dispatchEvent(new Event(eventName));
    await fixture.whenStable();
  }

  async function fillEverythingButSkills(): Promise<void> {
    await fill('job-title', 'Staff Angular Engineer');
    await fill('job-pitch', 'Own the recruiter dashboard end to end.');
    await fill('job-salary-min', '120000');
    await fill('job-salary-max', '150000');
    await fill('job-experience', 'Lead', 'change');
    await fill('job-workstyle', 'Hybrid', 'change');
  }

  async function addSkill(skill: string): Promise<void> {
    await fill('skill-input', skill);
    q<HTMLInputElement>('skill-input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await fixture.whenStable();
  }

  it('keeps submit disabled while required skills are empty, and enables it once a skill is added', async () => {
    await create();
    expect(submitButton().disabled).toBe(true);

    await fillEverythingButSkills();
    expect(fixture.componentInstance.form.controls.requiredSkills.value).toEqual([]);
    expect(submitButton().disabled).toBe(true);

    await addSkill('Angular');
    expect(fixture.componentInstance.form.controls.requiredSkills.value).toEqual(['Angular']);
    expect(submitButton().disabled).toBe(false);

    // Removing the only skill disables submit again.
    q<HTMLButtonElement>('skill-chip-remove')!.click();
    await fixture.whenStable();
    expect(submitButton().disabled).toBe(true);
    expect(q('skills-error')).not.toBeNull();
  });

  it('disables submit when salary max is below min', async () => {
    await create();
    await fillEverythingButSkills();
    await addSkill('Angular');
    expect(submitButton().disabled).toBe(false);

    await fill('job-salary-max', '90000');
    expect(submitButton().disabled).toBe(true);
    expect(q('salary-range-error')).not.toBeNull();
  });

  it('rejects a pitch longer than 120 characters', async () => {
    await create();
    await fillEverythingButSkills();
    await addSkill('Angular');
    fixture.componentInstance.form.controls.oneLinePitch.setValue('x'.repeat(121));
    await fixture.whenStable();
    expect(submitButton().disabled).toBe(true);
  });

  it('previews the live form values as the seeker card', async () => {
    await create();
    await fillEverythingButSkills();
    await addSkill('Angular');
    await addSkill('Signals');
    expect(q('preview-panel')).toBeNull();

    q<HTMLButtonElement>('preview-toggle')!.click();
    await fixture.whenStable();
    expect(q('preview-panel')).not.toBeNull();
    expect(q('preview-title')?.textContent?.trim()).toBe('Staff Angular Engineer');
    expect(q('preview-salary')?.textContent?.trim()).toBe('$120k – $150k');
    expect(q('preview-workstyle')?.textContent?.trim()).toBe('Hybrid');
    expect(el.querySelectorAll('[data-testid="preview-skill"]').length).toBe(2);

    await fill('job-title', 'Principal Angular Engineer');
    expect(q('preview-title')?.textContent?.trim()).toBe('Principal Angular Engineer');
  });

  it('POSTs a new job, toasts and navigates to /jobs', async () => {
    const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
    await create();
    await fillEverythingButSkills();
    await addSkill('Angular');
    q<HTMLFormElement>('job-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    const created = db.jobs['emp_techcorp'].find((j) => j.title === 'Staff Angular Engineer');
    expect(created).toMatchObject({
      requiredSkills: ['Angular'],
      salaryMin: 120000,
      salaryMax: 150000,
      experienceLevel: 'Lead',
      workStyle: 'Hybrid',
      status: 'Active',
    });
    expect(toast).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/jobs');
  });

  it('loads an existing job for editing and PUTs the changes', async () => {
    await create('job_1');
    expect(q<HTMLInputElement>('job-title')!.value).toBe('Senior Flutter Developer');
    expect(el.querySelectorAll('[data-testid="skill-chip"]').length).toBe(4);
    expect(submitButton().textContent?.trim()).toBe('Save changes');
    expect(submitButton().disabled).toBe(false);

    await fill('job-title', 'Lead Flutter Developer');
    q<HTMLFormElement>('job-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(db.jobs['emp_techcorp'].find((j) => j.id === 'job_1')?.title).toBe('Lead Flutter Developer');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/jobs');
  });

  it('shows an error state when the job cannot be loaded', async () => {
    await create('job_missing');
    expect(q('job-form-load-error')?.textContent).toContain('Job not found');
    expect(q('job-form')).toBeNull();
  });
});
