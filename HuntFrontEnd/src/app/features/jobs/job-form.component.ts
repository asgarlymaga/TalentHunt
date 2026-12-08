import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import {
  EXPERIENCE_LEVELS,
  ExperienceLevel,
  JobPosting,
  JobPostingInput,
  JobStatus,
  WORK_STYLES,
  WorkStyle,
} from '../../core/models';
import { JobsService } from '../../core/services/jobs.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { JobCardPreview, JobCardPreviewData, workStyleLabel } from '../../shared/job-card-preview/job-card-preview';
import { SkillChipInput } from './skill-chip-input';

export const PITCH_MAX_LENGTH = 120;

type JobForm = FormGroup<{
  title: FormControl<string>;
  oneLinePitch: FormControl<string>;
  requiredSkills: FormControl<string[]>;
  salaryMin: FormControl<number | null>;
  salaryMax: FormControl<number | null>;
  experienceLevel: FormControl<ExperienceLevel>;
  workStyle: FormControl<WorkStyle>;
  status: FormControl<JobStatus>;
}>;

/** Required skills must hold at least one entry (the critical rule from front.md). */
const nonEmptyList: ValidatorFn = (control: AbstractControl<string[]>): ValidationErrors | null =>
  Array.isArray(control.value) && control.value.length > 0 ? null : { required: true };

/** Salary max must be >= salary min when both are filled in. */
const salaryRange: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const min = group.get('salaryMin')?.value as number | null;
  const max = group.get('salaryMax')?.value as number | null;
  if (typeof min === 'number' && typeof max === 'number' && max < min) {
    return { salaryRange: true };
  }
  return null;
};

/** Trims text fields so "   " never passes as a title or pitch. */
const notBlank: ValidatorFn = (control: AbstractControl<string>): ValidationErrors | null =>
  typeof control.value === 'string' && control.value.trim().length === 0 ? { required: true } : null;

/*
 * This component powers vacancy creation and editing. We validate required skills to ensure recruiters
 * don't post vague roles. The preview button lets employers see how seekers will evaluate their posting
 * before publishing.
 *
 * Endpoints: GET /api/jobs/{id} (edit mode), POST /api/jobs (new), PUT /api/jobs/{id} (edit).
 * Decision it simplifies: "Is this posting specific and attractive enough to publish?"
 */
@Component({
  selector: 'app-job-form',
  imports: [ReactiveFormsModule, RouterLink, SkillChipInput, JobCardPreview],
  template: `
    <header class="page-header">
      <div>
        <a routerLink="/jobs" class="back" data-testid="job-form-back">← All jobs</a>
        <h1>{{ isEdit() ? 'Edit job' : 'Post a job' }}</h1>
        <p class="subtitle">
          {{ isEdit() ? 'Changes show on seekers’ cards right away.' : 'Seekers see this as a swipeable card.' }}
        </p>
      </div>
    </header>

    @if (loading()) {
      <div class="card loading" data-testid="job-form-loading" aria-busy="true">Loading job…</div>
    } @else if (loadError()) {
      <div class="alert" role="alert" data-testid="job-form-load-error">
        <p>{{ loadError() }}</p>
        <button type="button" class="btn btn-sm btn-ghost" (click)="load()">Try again</button>
        <a routerLink="/jobs" class="btn btn-sm btn-ghost">Back to jobs</a>
      </div>
    } @else {
      <div class="layout" [class.with-preview]="showPreview()">
        <form class="card form" [formGroup]="form" (ngSubmit)="submit()" novalidate data-testid="job-form">
          <div class="field">
            <label for="job-title">Job title</label>
            <input
              id="job-title"
              class="input"
              formControlName="title"
              maxlength="100"
              placeholder="e.g. Senior Flutter Developer"
              data-testid="job-title"
            />
            @if (showError('title')) {
              <span class="error">Give the role a title.</span>
            }
          </div>

          <div class="field">
            <label for="job-pitch">One-line pitch</label>
            <input
              id="job-pitch"
              class="input"
              formControlName="oneLinePitch"
              [attr.maxlength]="pitchMax"
              aria-describedby="job-pitch-count"
              placeholder="Why would someone swipe right?"
              data-testid="job-pitch"
            />
            <span class="hint counter" id="job-pitch-count" [class.full]="pitchLength() >= pitchMax">
              {{ pitchLength() }}/{{ pitchMax }}
            </span>
            @if (showError('oneLinePitch')) {
              <span class="error">Add a pitch of up to {{ pitchMax }} characters.</span>
            }
          </div>

          <div class="field">
            <label for="job-skill-input">Required skills</label>
            <app-skill-chip-input
              inputId="job-skill-input"
              describedBy="job-skills-hint"
              [skills]="value().requiredSkills"
              [invalid]="skillsTouched() && value().requiredSkills.length === 0"
              (skillsChange)="setSkills($event)"
              (touched)="skillsTouched.set(true)"
            />
            <span class="hint" id="job-skills-hint">Press Enter or type a comma after each skill.</span>
            @if (skillsTouched() && value().requiredSkills.length === 0) {
              <span class="error" data-testid="skills-error">Add at least one required skill.</span>
            }
          </div>

          <fieldset class="field salary">
            <legend>Salary range (per year, USD)</legend>
            <div class="row-2">
              <div class="field">
                <label for="job-salary-min">Minimum</label>
                <input
                  id="job-salary-min"
                  class="input"
                  type="number"
                  inputmode="numeric"
                  min="0"
                  step="1000"
                  formControlName="salaryMin"
                  data-testid="job-salary-min"
                />
              </div>
              <div class="field">
                <label for="job-salary-max">Maximum</label>
                <input
                  id="job-salary-max"
                  class="input"
                  type="number"
                  inputmode="numeric"
                  min="0"
                  step="1000"
                  formControlName="salaryMax"
                  [class.range-error]="form.hasError('salaryRange')"
                  data-testid="job-salary-max"
                />
              </div>
            </div>
            @if (form.hasError('salaryRange')) {
              <span class="error" data-testid="salary-range-error">Maximum must be at least the minimum.</span>
            } @else if (showError('salaryMin') || showError('salaryMax')) {
              <span class="error">Enter both salary bounds (0 or more).</span>
            }
          </fieldset>

          <div class="row-2">
            <div class="field">
              <label for="job-experience">Experience level</label>
              <select id="job-experience" class="select" formControlName="experienceLevel" data-testid="job-experience">
                @for (level of experienceLevels; track level) {
                  <option [value]="level">{{ level }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="job-workstyle">Work style</label>
              <select id="job-workstyle" class="select" formControlName="workStyle" data-testid="job-workstyle">
                @for (style of workStyles; track style) {
                  <option [value]="style">{{ workStyleLabel(style) }}</option>
                }
              </select>
            </div>
          </div>

          <fieldset class="field">
            <legend>Status</legend>
            <div class="segmented" role="radiogroup">
              <label [class.on]="value().status === 'Active'">
                <input type="radio" formControlName="status" value="Active" data-testid="job-status-active" />
                Active
              </label>
              <label [class.on]="value().status === 'Draft'">
                <input type="radio" formControlName="status" value="Draft" data-testid="job-status-draft" />
                Draft
              </label>
            </div>
            <span class="hint">Only active jobs appear in seekers’ swipe deck.</span>
          </fieldset>

          @if (saveError()) {
            <div class="alert" role="alert" data-testid="job-form-save-error">{{ saveError() }}</div>
          }

          <div class="actions">
            <button
              type="button"
              class="btn btn-ghost"
              [attr.aria-expanded]="showPreview()"
              aria-controls="job-preview-panel"
              data-testid="preview-toggle"
              (click)="togglePreview()"
            >
              {{ showPreview() ? 'Hide preview' : 'Preview candidate’s card' }}
            </button>
            <span class="spacer"></span>
            <a routerLink="/jobs" class="btn btn-ghost" data-testid="job-form-cancel">Cancel</a>
            <button type="submit" class="btn btn-primary" [disabled]="!canSubmit()" data-testid="job-submit">
              {{ submitLabel() }}
            </button>
          </div>
        </form>

        @if (showPreview()) {
          <aside id="job-preview-panel" class="preview" data-testid="preview-panel" aria-label="Candidate card preview">
            <p class="preview-label">What seekers see</p>
            <div class="phone">
              <app-job-card-preview [job]="previewJob()" />
            </div>
          </aside>
        }
      </div>
    }
  `,
  styles: `
    .back {
      display: inline-block;
      margin-bottom: var(--space-2);
      font-size: 0.9rem;
      text-decoration: none;
    }
    .loading {
      color: var(--muted);
    }
    .alert {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      p {
        flex-basis: 100%;
        margin: 0;
      }
    }
    .layout {
      display: grid;
      gap: var(--space-6);
      align-items: start;
    }
    @media (min-width: 960px) {
      .layout.with-preview {
        grid-template-columns: minmax(0, 1fr) 400px;
      }
      .preview {
        position: sticky;
        top: var(--space-6);
      }
    }
    .form {
      max-width: 760px;
      min-width: 0;
    }
    fieldset {
      margin: 0;
      padding: 0;
      border: 0;
      min-width: 0;
    }
    legend {
      padding: 0;
      margin-bottom: var(--space-1);
      font-weight: 600;
      font-size: 0.9rem;
    }
    .salary .field label {
      font-weight: 500;
      color: var(--muted);
    }
    .range-error {
      border-color: var(--clay);
    }
    .counter {
      justify-self: end;
      &.full {
        color: var(--clay);
      }
    }
    .segmented {
      display: inline-flex;
      width: max-content;
      padding: 3px;
      border: 1.5px solid var(--line);
      border-radius: 999px;
      background: var(--bone);
      label {
        position: relative;
        padding: 6px 16px;
        border-radius: 999px;
        font-weight: 600;
        font-size: 0.9rem;
        color: var(--muted);
        cursor: pointer;
      }
      label.on {
        background: var(--ink);
        color: var(--bone);
      }
      label:has(input:focus-visible) {
        outline: 2px solid var(--focus);
        outline-offset: 2px;
      }
      input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
      padding-top: var(--space-2);
      border-top: 1px solid var(--line);
    }
    .spacer {
      flex: 1;
    }
    @media (max-width: 640px) {
      .actions .btn {
        flex: 1 1 100%;
      }
      .spacer {
        display: none;
      }
    }
    .preview-label {
      margin: 0 0 var(--space-3);
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .phone {
      display: flex;
      justify-content: center;
      padding: var(--space-6) var(--space-4);
      background: var(--bone);
      border: 1.5px solid var(--line);
      border-radius: 28px;
    }
  `,
})
export class JobFormComponent implements OnInit {
  /** Route param of /jobs/:id/edit, bound by withComponentInputBinding. Undefined on /jobs/new. */
  readonly id = input<string>();

  private readonly jobs = inject(JobsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly experienceLevels = EXPERIENCE_LEVELS;
  protected readonly workStyles = WORK_STYLES;
  protected readonly workStyleLabel = workStyleLabel;
  protected readonly pitchMax = PITCH_MAX_LENGTH;

  readonly form: JobForm = new FormGroup(
    {
      title: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
      oneLinePitch: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, notBlank, Validators.maxLength(PITCH_MAX_LENGTH)],
      }),
      requiredSkills: new FormControl<string[]>([], { nonNullable: true, validators: [nonEmptyList] }),
      salaryMin: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
      salaryMax: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
      experienceLevel: new FormControl<ExperienceLevel>('Mid', { nonNullable: true }),
      workStyle: new FormControl<WorkStyle>('Remote', { nonNullable: true }),
      status: new FormControl<JobStatus>('Active', { nonNullable: true }),
    },
    { validators: [salaryRange] },
  );

  // Form state mirrored into signals so the template, preview and submit button stay in sync (zoneless).
  protected readonly value = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });
  private readonly status = toSignal(this.form.statusChanges, { initialValue: this.form.status });

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly showPreview = signal(false);
  protected readonly skillsTouched = signal(false);

  readonly isEdit = computed(() => !!this.id());
  protected readonly pitchLength = computed(() => this.value().oneLinePitch.length);

  /** Submit stays disabled until every field is valid AND at least one required skill exists. */
  readonly canSubmit = computed(
    () => this.status() === 'VALID' && this.value().requiredSkills.length > 0 && !this.saving() && !this.loading(),
  );

  protected readonly submitLabel = computed(() => {
    if (this.saving()) return 'Saving…';
    if (this.isEdit()) return 'Save changes';
    return this.value().status === 'Draft' ? 'Save draft' : 'Publish job';
  });

  protected readonly previewJob = computed<JobCardPreviewData>(() => {
    const v = this.value();
    return {
      title: v.title,
      oneLinePitch: v.oneLinePitch,
      requiredSkills: v.requiredSkills,
      salaryMin: v.salaryMin,
      salaryMax: v.salaryMax,
      experienceLevel: v.experienceLevel,
      workStyle: v.workStyle,
      companyName: this.auth.user()?.companyName ?? null,
    };
  });

  ngOnInit(): void {
    if (this.id()) {
      this.load();
    }
  }

  load(): void {
    const id = this.id();
    if (!id) return;
    this.loading.set(true);
    this.loadError.set(null);
    this.jobs
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (job) => {
          this.fill(job);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loadError.set(apiErrorMessage(err, 'This job could not be loaded.'));
          this.loading.set(false);
        },
      });
  }

  setSkills(skills: string[]): void {
    const control = this.form.controls.requiredSkills;
    control.setValue(skills);
    control.markAsDirty();
    this.skillsTouched.set(true);
  }

  togglePreview(): void {
    this.showPreview.update((open) => !open);
  }

  protected showError(name: keyof JobForm['controls']): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  submit(): void {
    if (!this.canSubmit()) {
      this.form.markAllAsTouched();
      this.skillsTouched.set(true);
      return;
    }
    const v = this.form.getRawValue();
    const body: JobPostingInput = {
      title: v.title.trim(),
      oneLinePitch: v.oneLinePitch.trim(),
      requiredSkills: v.requiredSkills,
      salaryMin: v.salaryMin ?? 0,
      salaryMax: v.salaryMax ?? 0,
      experienceLevel: v.experienceLevel,
      workStyle: v.workStyle,
      status: v.status,
    };
    const id = this.id();
    const request = id ? this.jobs.update(id, body) : this.jobs.create(body);

    this.saving.set(true);
    this.saveError.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.toast.success(this.successMessage(saved, !!id));
        void this.router.navigateByUrl('/jobs');
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const message = apiErrorMessage(err, 'The job could not be saved.');
        this.saveError.set(message);
        this.toast.error(message);
      },
    });
  }

  private successMessage(job: JobPosting, edited: boolean): string {
    if (edited) return `Saved “${job.title}”.`;
    return job.status === 'Draft' ? `Saved “${job.title}” as a draft.` : `Published “${job.title}”.`;
  }

  private fill(job: JobPosting): void {
    this.form.setValue({
      title: job.title,
      oneLinePitch: job.oneLinePitch,
      requiredSkills: [...job.requiredSkills],
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      experienceLevel: job.experienceLevel,
      workStyle: job.workStyle,
      status: job.status,
    });
    this.form.markAsPristine();
  }
}
