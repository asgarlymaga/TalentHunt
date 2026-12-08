import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { JobPosting } from '../../core/models';
import { JobsService } from '../../core/services/jobs.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { salaryRangeLabel, workStyleLabel } from '../../shared/job-card-preview/job-card-preview';

/**
 * The employer's vacancies with their status (Active/Draft), pay, level, skills and pipeline size.
 * Endpoints: GET /api/jobs.
 * Decision it simplifies: "Which job needs my attention next?" — candidate counts and draft badges
 * show where to review candidates and what still has to be published.
 */
@Component({
  selector: 'app-job-list',
  imports: [RouterLink],
  template: `
    <header class="page-header">
      <div>
        <h1>Jobs</h1>
        <p class="subtitle">
          @if (jobs().length) {
            {{ activeCount() }} active · {{ draftCount() }} draft
          } @else {
            Your vacancies and their candidate pipelines.
          }
        </p>
      </div>
      <a routerLink="/jobs/new" class="btn btn-primary" data-testid="post-job">+ Post a job</a>
    </header>

    @if (loading()) {
      <ul class="jobs" aria-busy="true" data-testid="jobs-loading">
        @for (i of skeletons; track i) {
          <li class="card skeleton"></li>
        }
      </ul>
    } @else if (error()) {
      <div class="alert" role="alert" data-testid="jobs-error">
        <span>{{ error() }}</span>
        <button type="button" class="btn btn-sm btn-ghost" (click)="load()">Try again</button>
      </div>
    } @else if (jobs().length === 0) {
      <div class="empty-state" data-testid="jobs-empty">
        <h2>No jobs yet</h2>
        <p>Post your first vacancy and it will appear in seekers’ swipe deck.</p>
        <a routerLink="/jobs/new" class="btn btn-primary">Post a job</a>
      </div>
    } @else {
      <ul class="jobs" data-testid="job-list">
        @for (job of jobs(); track job.id) {
          <li class="card job" data-testid="job-row" [attr.data-job-id]="job.id">
            <div class="head">
              <h2 class="title">{{ job.title }}</h2>
              <span
                class="badge"
                [class.badge-active]="job.status === 'Active'"
                [class.badge-draft]="job.status === 'Draft'"
                data-testid="job-status"
              >
                {{ job.status }}
              </span>
            </div>
            <p class="pitch muted">{{ job.oneLinePitch }}</p>
            <ul class="facts">
              <li data-testid="job-salary">{{ salary(job) }}</li>
              <li>{{ job.experienceLevel }}</li>
              <li>{{ workStyle(job) }}</li>
            </ul>
            <ul class="chips" aria-label="Required skills">
              @for (skill of job.requiredSkills; track skill) {
                <li class="chip">{{ skill }}</li>
              }
            </ul>
            <div class="foot">
              <span class="count" data-testid="job-candidate-count">
                <strong>{{ job.candidateCount }}</strong>
                {{ job.candidateCount === 1 ? 'candidate' : 'candidates' }}
              </span>
              <div class="actions">
                <a
                  class="btn btn-sm btn-ghost"
                  [routerLink]="['/jobs', job.id, 'edit']"
                  data-testid="job-edit"
                  [attr.aria-label]="'Edit ' + job.title"
                  >Edit</a
                >
                <a
                  class="btn btn-sm"
                  [routerLink]="['/jobs', job.id, 'candidates']"
                  data-testid="job-candidates"
                  [attr.aria-label]="'Candidates for ' + job.title"
                  >Candidates</a
                >
              </div>
            </div>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .jobs {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
      gap: var(--space-4);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .job {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      min-width: 0;
    }
    .head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-3);
    }
    .title {
      margin: 0;
      font-size: 1.25rem;
      overflow-wrap: anywhere;
    }
    .pitch {
      margin: 0;
      font-style: italic;
    }
    .facts {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-4);
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 0.9rem;
      font-weight: 600;
    }
    .chips {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .foot {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin-top: auto;
      padding-top: var(--space-3);
      border-top: 1px solid var(--line);
    }
    .count {
      color: var(--muted);
      font-size: 0.9rem;
      strong {
        color: var(--ink);
        font-size: 1.1rem;
      }
    }
    .actions {
      display: flex;
      gap: var(--space-2);
    }
    .alert {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
    }
    .empty-state h2 {
      color: var(--ink);
    }
    .skeleton {
      height: 220px;
      background: linear-gradient(90deg, var(--card), var(--bone), var(--card));
      background-size: 200% 100%;
      animation: shimmer 1.2s linear infinite;
    }
    @keyframes shimmer {
      to {
        background-position: -200% 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .skeleton {
        animation: none;
      }
    }
  `,
})
export class JobListComponent implements OnInit {
  private readonly jobsService = inject(JobsService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly skeletons = [1, 2, 3];
  readonly jobs = signal<JobPosting[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  protected readonly activeCount = computed(() => this.jobs().filter((j) => j.status === 'Active').length);
  protected readonly draftCount = computed(() => this.jobs().filter((j) => j.status === 'Draft').length);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.jobsService
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (jobs) => {
          this.jobs.set(jobs);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          const message = apiErrorMessage(err, 'Your jobs could not be loaded.');
          this.error.set(message);
          this.toast.error(message);
          this.loading.set(false);
        },
      });
  }

  protected salary(job: JobPosting): string {
    return salaryRangeLabel(job.salaryMin, job.salaryMax);
  }

  protected workStyle(job: JobPosting): string {
    return workStyleLabel(job.workStyle);
  }
}
