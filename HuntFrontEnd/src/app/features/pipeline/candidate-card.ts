import { DatePipe } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { CandidateCard } from '../../core/models';
import { formatSalary, scorePercent, skillOverlapPercent } from '../../core/utils/skill-overlap';
import { EmployerSwipeAction } from './employer-swipe-action';

/**
 * One anonymized candidate in the pipeline (index-card look of the seeker app).
 * (a) Calls no endpoint itself; its EmployerSwipeAction calls POST /api/jobs/{id}/swipe, and the CV link
 *     points at Application.CvSnapshotUrl from GET /api/jobs/{id}/candidates.
 * (b) Simplifies "is this person a fit?": skills overlap and compatibility come first, the name never appears,
 *     and the full breakdown / CV is one click away. CV links say Generated vs Uploaded so recruiters
 *     know whether they are reading an auto-built profile or the candidate's own file.
 */
@Component({
  selector: 'app-pipeline-candidate-card',
  imports: [DatePipe, EmployerSwipeAction],
  template: `
    @let c = candidate();
    <article
      class="cand"
      [class.is-open]="expanded()"
      [attr.data-testid]="'candidate-card-' + c.candidateId"
    >
      <!-- The summary is plain content so screen readers keep its structure (e.g. the progressbar);
           a mouse click anywhere on it still expands the card, while keyboard and assistive-tech
           users get the dedicated toggle button below. -->
      <div class="summary" (click)="toggle()">
        <span class="top">
          <span class="label" data-testid="candidate-label">{{ c.anonymousLabel }}</span>
          <span class="score" data-testid="compat-score">{{ score() }}% match</span>
        </span>
        <span class="headline">{{ c.headline }}</span>

        <span class="overlap">
          <span class="overlap-row">
            <span class="muted">Skills overlap</span>
            <strong data-testid="skill-overlap">{{ overlap() }}%</strong>
          </span>
          <span
            class="bar"
            role="progressbar"
            aria-label="Skills overlap"
            [attr.aria-valuenow]="overlap()"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <span class="fill" [style.width.%]="overlap()"></span>
          </span>
        </span>

        <span class="chips">
          @for (s of c.matchedSkills; track s) {
            <span class="chip chip-match" data-testid="skill-match">✓ {{ s }}</span>
          }
          @for (s of c.missingSkills; track s) {
            <span class="chip chip-miss" data-testid="skill-miss">✕ {{ s }}</span>
          }
        </span>

        <span class="facts">
          <span>{{ c.experienceLevel }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ workStyleLabel() }}</span>
          <span aria-hidden="true">·</span>
          <span>expects {{ salary() }}</span>
        </span>
        @if (c.stage === 'Applied' && c.application; as app) {
          <span class="cv-hint">
            CV:
            <span
              class="badge"
              [class.badge-active]="app.cvSource === 'Uploaded'"
              data-testid="cv-source-badge"
              >{{ app.cvSource }}</span
            >
          </span>
        }
      </div>

      <button
        type="button"
        class="toggle"
        [attr.aria-expanded]="expanded()"
        [attr.aria-controls]="detailsId()"
        data-testid="candidate-toggle"
        (click)="toggle()"
      >
        {{ toggleLabel() }}
        <span class="visually-hidden"> for {{ c.anonymousLabel }}</span>
      </button>

      @if (expanded()) {
        <div class="details" [id]="detailsId()" data-testid="candidate-details">
          <p class="breakdown-title">
            Has {{ c.matchedSkills.length }} of
            {{ c.matchedSkills.length + c.missingSkills.length }} required skills
          </p>
          <dl>
            <dt>Matched</dt>
            <dd>{{ c.matchedSkills.length ? c.matchedSkills.join(', ') : 'None' }}</dd>
            <dt>Missing</dt>
            <dd>{{ c.missingSkills.length ? c.missingSkills.join(', ') : 'None' }}</dd>
            <dt>Compatibility</dt>
            <dd>{{ score() }}%</dd>
            <dt>Swiped right</dt>
            <dd>{{ c.swipedAt | date: 'mediumDate' }}</dd>
          </dl>
          @if (c.stage === 'Applied' && c.application; as app) {
            <!-- The CV that was emailed; the label tells the recruiter whether it is an
                 auto-generated profile CV or the candidate's own file. -->
            <a
              class="cv-link"
              [href]="app.cvSnapshotUrl"
              target="_blank"
              rel="noopener noreferrer"
              data-testid="cv-link"
            >
              <span
                class="badge"
                [class.badge-active]="app.cvSource === 'Uploaded'"
                data-testid="cv-source"
                >{{ app.cvSource }}</span
              >
              <span class="cv-name">{{ app.cvFileName }}</span>
              <span class="muted cv-date">sent {{ app.sentAt | date: 'mediumDate' }}</span>
            </a>
          } @else if (!c.application) {
            <p class="note muted" data-testid="cv-pending-note">
              The full CV arrives by email once this candidate applies.
            </p>
          }
        </div>
      }

      <div class="actions">
        <app-employer-swipe-action
          [jobId]="jobId()"
          [candidate]="c"
          (changed)="changed.emit($event)"
        />
      </div>
    </article>
  `,
  styles: `
    .cand {
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow);
      overflow: hidden;
    }
    .cand.is-open {
      border-color: var(--ink);
    }
    .summary {
      display: grid;
      gap: var(--space-3);
      padding: var(--space-4) var(--space-4) var(--space-2);
      cursor: pointer;
    }
    .toggle {
      display: block;
      margin: 0 var(--space-4) var(--space-3);
      padding: 0;
      border: 0;
      background: none;
      color: var(--muted);
      font: inherit;
      font-size: 0.8rem;
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 3px;
      cursor: pointer;
    }
    .toggle:hover {
      color: var(--ink);
    }
    .cv-hint {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: 0.8rem;
      color: var(--muted);
    }
    .top,
    .overlap-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }
    .label {
      font-family: var(--font-display);
      font-size: 1.1rem;
      font-weight: 600;
    }
    .score {
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid var(--forest);
      color: var(--forest);
      background: var(--forest-soft);
      font-size: 0.8rem;
      font-weight: 700;
      white-space: nowrap;
    }
    .headline {
      font-style: italic;
      color: var(--muted);
      font-size: 0.9rem;
    }
    .overlap {
      display: grid;
      gap: var(--space-1);
      font-size: 0.85rem;
    }
    .bar {
      display: block;
      height: 6px;
      border-radius: 999px;
      background: var(--clay-soft);
      overflow: hidden;
    }
    .fill {
      display: block;
      height: 100%;
      background: var(--forest);
    }
    .facts {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1);
      font-size: 0.85rem;
    }
    .details {
      padding: 0 var(--space-4) var(--space-4);
      border-top: 1px dashed var(--line);
      font-size: 0.85rem;
    }
    .breakdown-title {
      margin: var(--space-3) 0 var(--space-2);
      font-weight: 600;
    }
    dl {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: var(--space-1) var(--space-3);
      margin: 0 0 var(--space-2);
    }
    dt {
      color: var(--muted);
    }
    dd {
      margin: 0;
    }
    .note {
      margin: 0;
    }
    .cv-link {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin: var(--space-2) 0 0;
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      background: var(--bone);
      font-size: 0.85rem;
      text-decoration: none;
    }
    .cv-link:hover .cv-name {
      text-decoration: underline;
    }
    .cv-name {
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      padding: 0 var(--space-4) var(--space-4);
    }
  `,
})
export class PipelineCandidateCard {
  readonly jobId = input.required<string>();
  readonly candidate = input.required<CandidateCard>();

  /** Re-emits the updated card from EmployerSwipeAction. */
  readonly changed = output<CandidateCard>();

  protected readonly expanded = signal(false);

  protected readonly overlap = computed(() => skillOverlapPercent(this.candidate()));
  protected readonly score = computed(() => scorePercent(this.candidate().compatibilityScore));
  protected readonly salary = computed(() => formatSalary(this.candidate().expectedSalary));
  protected readonly workStyleLabel = computed(() =>
    this.candidate().workStyle === 'OnSite' ? 'On-site' : this.candidate().workStyle,
  );
  protected readonly detailsId = computed(() => `cand-details-${this.candidate().candidateId}`);

  /** Says what expanding actually shows: only applicants have a CV to open. */
  protected readonly toggleLabel = computed(() => {
    const hasCv = this.candidate().application !== null;
    if (this.expanded()) {
      return hasCv ? 'Hide CV & breakdown' : 'Hide breakdown';
    }
    return hasCv ? 'View full CV & breakdown' : 'View skills breakdown';
  });

  protected toggle(): void {
    this.expanded.update((open) => !open);
  }
}
