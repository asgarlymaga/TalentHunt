import { Component, computed, input } from '@angular/core';
import { JobPostingInput, WorkStyle } from '../../core/models';
import { formatSalary } from '../../core/utils/skill-overlap';

/** The fields the seeker's job card shows. A full JobPostingInput (or JobPosting) also fits. */
export type JobCardPreviewData = Pick<
  JobPostingInput,
  'title' | 'oneLinePitch' | 'requiredSkills' | 'experienceLevel' | 'workStyle'
> & {
  /** Salary bounds may be blank while a recruiter is still typing. */
  salaryMin: number | null;
  salaryMax: number | null;
  companyName?: string | null;
};

const WORK_STYLE_LABELS: Record<WorkStyle, string> = {
  Remote: 'Remote',
  Hybrid: 'Hybrid',
  OnSite: 'On-site',
};

/** Human label for a work style ("OnSite" -> "On-site"). */
export function workStyleLabel(style: WorkStyle): string {
  return WORK_STYLE_LABELS[style] ?? style;
}

/** Salary range as seekers see it on the card, e.g. "$120k – $150k". */
export function salaryRangeLabel(min: number | null, max: number | null): string {
  const hasMin = typeof min === 'number' && Number.isFinite(min);
  const hasMax = typeof max === 'number' && Number.isFinite(max);
  if (hasMin && hasMax) return `${formatSalary(min)} – ${formatSalary(max)}`;
  if (hasMin) return `From ${formatSalary(min)}`;
  if (hasMax) return `Up to ${formatSalary(max)}`;
  return 'Salary not set';
}

/**
 * Seeker-side job card, mirroring HuntMobile/lib/shared_widgets/job_card.dart (white ticket card,
 * uppercase company, Fraunces title, quoted italic pitch, bone skill chips, salary/work style/level row).
 * Endpoints: none, it only renders the data it is given.
 * Decision it simplifies: "Will seekers understand and want this role?" — the recruiter sees the exact
 * card a seeker swipes on before publishing.
 */
@Component({
  selector: 'app-job-card-preview',
  template: `
    <article class="ticket" data-testid="job-card-preview" aria-label="Job card as seekers see it">
      <p class="company" data-testid="preview-company">{{ company() }}</p>
      <h3 class="title" data-testid="preview-title" [class.placeholder]="!job().title.trim()">
        {{ job().title.trim() || 'Job title' }}
      </h3>
      <p class="pitch" data-testid="preview-pitch" [class.placeholder]="!job().oneLinePitch.trim()">
        “{{ job().oneLinePitch.trim() || 'Your one-line pitch' }}”
      </p>
      <hr />
      @if (job().requiredSkills.length) {
        <ul class="skills" aria-label="Required skills">
          @for (skill of job().requiredSkills; track skill) {
            <li class="skill" data-testid="preview-skill">{{ skill }}</li>
          }
        </ul>
      } @else {
        <p class="no-skills">Required skills appear here</p>
      }
      <dl class="meta">
        <div class="meta-item">
          <dt class="visually-hidden">Salary</dt>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M17 6.5C17 4.6 14.8 3.5 12 3.5S7 4.6 7 6.7c0 4.8 10 2.7 10 7.8 0 2.2-2.3 3.5-5 3.5s-5-1.2-5-3.3" /></svg>
          <dd data-testid="preview-salary">{{ salary() }}</dd>
        </div>
        <div class="meta-item">
          <dt class="visually-hidden">Work style</dt>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
          <dd data-testid="preview-workstyle">{{ workStyle() }}</dd>
        </div>
        <div class="meta-item">
          <dt class="visually-hidden">Experience</dt>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" /></svg>
          <dd data-testid="preview-experience">{{ job().experienceLevel }}</dd>
        </div>
      </dl>
    </article>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      max-width: 360px;
    }
    .ticket {
      display: flex;
      flex-direction: column;
      min-height: 440px;
      padding: 24px;
      background: #fff;
      color: var(--ink);
      border: 2px solid rgb(30 32 34 / 15%);
      border-radius: 20px;
      box-shadow: 0 8px 16px rgb(30 32 34 / 8%);
      overflow-wrap: anywhere;
    }
    .company {
      margin: 0 0 12px;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 1.2px;
      text-transform: uppercase;
      color: var(--muted);
    }
    .title {
      margin: 0 0 8px;
      font-family: var(--font-display);
      font-size: 26px;
      font-weight: 700;
      line-height: 1.15;
    }
    .pitch {
      margin: 0;
      font-size: 16px;
      font-style: italic;
      color: rgb(30 32 34 / 80%);
    }
    .placeholder {
      color: var(--muted);
      opacity: 0.7;
    }
    hr {
      margin: 20px 0 16px;
      border: 0;
      border-top: 1px solid var(--line);
    }
    .skills {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .skill {
      padding: 6px 12px;
      background: var(--bone);
      border: 1px solid var(--line);
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
    }
    .no-skills {
      margin: 0;
      font-size: 14px;
      color: var(--muted);
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 8px 12px;
      margin: auto 0 0;
      padding-top: 24px;
    }
    .meta-item {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 13px;
      font-weight: 600;
    }
    dd {
      margin: 0;
    }
    svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: var(--forest);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class JobCardPreview {
  readonly job = input.required<JobCardPreviewData>();

  protected readonly company = computed(() => this.job().companyName?.trim() || 'Your company');
  protected readonly salary = computed(() => salaryRangeLabel(this.job().salaryMin, this.job().salaryMax));
  protected readonly workStyle = computed(() => workStyleLabel(this.job().workStyle));
}
