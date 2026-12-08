import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription, forkJoin } from 'rxjs';
import { CANDIDATE_STAGES, CandidateCard, CandidateStage, JobPosting } from '../../core/models';
import { CandidatesService } from '../../core/services/candidates.service';
import { JobsService } from '../../core/services/jobs.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { formatSalary } from '../../core/utils/skill-overlap';
import { PipelineCandidateCard } from './candidate-card';

interface StageMeta {
  title: string;
  hint: string;
  empty: string;
}

const STAGE_META: Record<CandidateStage, StageMeta> = {
  RightSwiped: {
    title: 'Right-swiped',
    hint: 'Interested in the role, waiting on you',
    empty: 'No new candidates waiting on you.',
  },
  Matched: {
    title: 'Matched',
    hint: 'You and the candidate both said yes',
    empty: 'Mark candidates as interested to match.',
  },
  Applied: {
    title: 'Applied',
    hint: 'CV sent to your contact email',
    empty: 'No applications yet.',
  },
};

/*
 * "The pipeline separates candidates by engagement stage. We hide names and show skills first so recruiters
 * evaluate fit before unconscious bias kicks in. CV links are labeled so recruiters know what they're reviewing."
 *
 * (a) Calls GET /api/jobs/{id} (header) and GET /api/jobs/{id}/candidates on load; each card's
 *     EmployerSwipeAction calls POST /api/jobs/{id}/swipe and the returned card is moved between columns.
 * (b) Simplifies "who should I talk to next?": one board per job, columns by stage with counts,
 *     candidates sorted by compatibility, anonymized until the recruiter has judged fit.
 */
@Component({
  selector: 'app-candidate-pipeline',
  imports: [RouterLink, PipelineCandidateCard],
  template: `
    <a routerLink="/jobs" class="back muted" data-testid="back-to-jobs">← All jobs</a>

    @if (loading()) {
      <div class="loading" role="status" aria-live="polite" data-testid="pipeline-loading">
        <span class="muted">Loading candidates…</span>
        <div class="skeleton-row" aria-hidden="true">
          <div class="skeleton"></div>
          <div class="skeleton"></div>
          <div class="skeleton"></div>
        </div>
      </div>
    } @else if (error(); as message) {
      <div class="alert error-box" role="alert" data-testid="pipeline-error">
        <span>{{ message }}</span>
        <button
          type="button"
          class="btn btn-sm btn-ghost"
          data-testid="pipeline-retry"
          (click)="reload()"
        >
          Try again
        </button>
      </div>
    } @else {
      @if (job(); as j) {
        <header class="page-header">
          <div class="head">
            <div class="title-row">
              <h1 data-testid="pipeline-job-title">{{ j.title }}</h1>
              <span
                class="badge"
                [class.badge-active]="j.status === 'Active'"
                [class.badge-draft]="j.status === 'Draft'"
              >
                {{ j.status }}
              </span>
            </div>
            <p class="subtitle">{{ j.oneLinePitch }}</p>
            <p class="meta muted">
              {{ j.experienceLevel }} · {{ j.workStyle === 'OnSite' ? 'On-site' : j.workStyle }} ·
              {{ salaryRange() }} · {{ total() }} {{ total() === 1 ? 'candidate' : 'candidates' }}
            </p>
          </div>
          <a
            class="btn btn-ghost btn-sm"
            [routerLink]="['/jobs', j.id, 'edit']"
            data-testid="edit-job-link"
            >Edit job</a
          >
        </header>
      }

      @if (total() === 0) {
        <div class="empty-state" data-testid="pipeline-empty">
          <h2>No candidates yet</h2>
          <p>
            When seekers swipe right on this job they appear here.
            @if (job()?.status === 'Draft') {
              Publish the job so seekers can find it.
            }
          </p>
        </div>
      } @else {
        <div class="board" data-testid="pipeline-board">
          @for (col of columns(); track col.stage) {
            <section
              class="column"
              [attr.aria-labelledby]="'col-' + col.stage"
              [attr.data-testid]="'column-' + col.stage"
            >
              <header class="col-head">
                <h2 [id]="'col-' + col.stage">{{ col.meta.title }}</h2>
                <span
                  class="count"
                  [attr.data-testid]="'count-' + col.stage"
                  [attr.aria-label]="col.cards.length + ' candidates'"
                >
                  {{ col.cards.length }}
                </span>
              </header>
              <p class="hint muted">{{ col.meta.hint }}</p>
              <div class="cards">
                @for (c of col.cards; track c.candidateId) {
                  <app-pipeline-candidate-card
                    [jobId]="id()"
                    [candidate]="c"
                    (changed)="onCandidateChanged($event)"
                  />
                } @empty {
                  <p class="col-empty muted">{{ col.meta.empty }}</p>
                }
              </div>
            </section>
          }
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .back {
      display: inline-block;
      margin-bottom: var(--space-4);
      text-decoration: none;
      font-weight: 600;
      font-size: 0.9rem;
    }
    .back:hover {
      color: var(--ink);
    }
    .title-row {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      flex-wrap: wrap;
    }
    .meta {
      margin: var(--space-1) 0 0;
      font-size: 0.9rem;
    }
    .error-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      flex-wrap: wrap;
    }
    .empty-state {
      margin-bottom: var(--space-6);
      padding: var(--space-8) var(--space-4);
    }
    .board {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--space-4);
      align-items: start;
    }
    .column {
      background: rgb(30 32 34 / 3%);
      border: 1px solid var(--line);
      border-radius: var(--radius-lg);
      padding: var(--space-3);
      min-width: 0;
    }
    .col-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      padding: 0 var(--space-1);
    }
    .col-head h2 {
      margin: 0;
      font-size: 1.15rem;
    }
    .count {
      min-width: 28px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--ink);
      color: var(--bone);
      font-size: 0.8rem;
      font-weight: 700;
      text-align: center;
    }
    .hint {
      margin: var(--space-1) var(--space-1) var(--space-3);
      font-size: 0.8rem;
    }
    .cards {
      display: grid;
      gap: var(--space-3);
    }
    .col-empty {
      margin: 0;
      padding: var(--space-6) var(--space-3);
      border: 1.5px dashed var(--line);
      border-radius: var(--radius);
      text-align: center;
      font-size: 0.85rem;
    }
    .skeleton-row {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--space-4);
      margin-top: var(--space-4);
    }
    .skeleton {
      height: 220px;
      border-radius: var(--radius-lg);
      background: var(--line);
      opacity: 0.5;
    }
    @media (max-width: 900px) {
      .board,
      .skeleton-row {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class CandidatePipelineComponent {
  private readonly jobsApi = inject(JobsService);
  private readonly candidatesApi = inject(CandidatesService);
  private readonly toasts = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Route param :id, bound through withComponentInputBinding(). */
  readonly id = input.required<string>();

  protected readonly job = signal<JobPosting | null>(null);
  protected readonly candidates = signal<CandidateCard[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly total = computed(() => this.candidates().length);
  protected readonly salaryRange = computed(() => {
    const j = this.job();
    return j ? `${formatSalary(j.salaryMin)}–${formatSalary(j.salaryMax)}` : '';
  });

  /** Columns in CANDIDATE_STAGES order; within a column the best fit comes first. */
  protected readonly columns = computed(() => {
    const all = this.candidates();
    return CANDIDATE_STAGES.map((stage) => ({
      stage,
      meta: STAGE_META[stage],
      cards: all
        .filter((c) => c.stage === stage)
        .sort((a, b) => b.compatibilityScore - a.compatibilityScore),
    }));
  });

  private loadSub: Subscription | null = null;

  constructor() {
    effect((onCleanup) => {
      const jobId = this.id();
      untracked(() => this.load(jobId));
      onCleanup(() => this.loadSub?.unsubscribe());
    });
  }

  protected reload(): void {
    this.load(this.id());
  }

  /** Replaces the card the API returned; a changed stage moves it to the matching column. */
  protected onCandidateChanged(updated: CandidateCard): void {
    this.candidates.update((list) =>
      list.map((c) => (c.candidateId === updated.candidateId ? updated : c)),
    );
    // Moving a card to another column re-creates it, which drops keyboard focus to <body>.
    // Put focus back on the moved card's action (this also scrolls it into view on phones).
    afterNextRender(
      () => {
        const active = document.activeElement;
        if (active && active !== document.body && this.host.nativeElement.contains(active)) {
          return; // Focus survived (card stayed in place); leave it alone.
        }
        this.host.nativeElement
          .querySelector<HTMLElement>(
            `[data-testid="candidate-card-${updated.candidateId}"] [data-testid="interested-button"]`,
          )
          ?.focus();
      },
      { injector: this.injector },
    );
  }

  private load(jobId: string): void {
    this.loadSub?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.loadSub = forkJoin({
      job: this.jobsApi.get(jobId),
      candidates: this.candidatesApi.list(jobId),
    }).subscribe({
      next: ({ job, candidates }) => {
        this.job.set(job);
        this.candidates.set(candidates);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        const message = apiErrorMessage(err, 'Could not load this job’s candidates.');
        this.job.set(null);
        this.candidates.set([]);
        this.error.set(message);
        this.loading.set(false);
        this.toasts.error(message);
      },
    });
  }
}
