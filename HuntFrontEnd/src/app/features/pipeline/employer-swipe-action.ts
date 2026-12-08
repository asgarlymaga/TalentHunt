import {
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CandidateCard, SwipeDirection } from '../../core/models';
import { CandidatesService } from '../../core/services/candidates.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/api-error';

/**
 * "Interested" toggle on a pipeline card.
 * (a) Calls POST /api/jobs/{id}/swipe with direction Right (sets Match.EmployerSwipedRight = true)
 *     or Left (withdraws interest); the response is the updated CandidateCard.
 * (b) Simplifies the recruiter's "do I want to talk to this person?" decision to one reversible click,
 *     with immediate feedback (button state + toast) so they can keep triaging without second-guessing.
 */
@Component({
  selector: 'app-employer-swipe-action',
  template: `
    <button
      type="button"
      class="btn btn-sm swipe-btn"
      [class.btn-primary]="interested()"
      [class.btn-ghost]="!interested()"
      [class.is-pending]="pending()"
      [disabled]="pending()"
      [attr.aria-pressed]="interested()"
      [attr.aria-busy]="pending()"
      [attr.aria-label]="ariaLabel()"
      data-testid="interested-button"
      (click)="toggle()"
    >
      @if (pending()) {
        <span class="spinner" aria-hidden="true"></span>
      }
      {{ label() }}
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .swipe-btn {
      min-width: 128px;
    }
    .is-pending:disabled {
      opacity: 0.75;
      cursor: progress;
    }
    .spinner {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 2px solid currentColor;
      border-right-color: transparent;
      animation: spin 700ms linear infinite;
    }
    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .spinner {
        animation: none;
      }
    }
  `,
})
export class EmployerSwipeAction {
  private readonly candidates = inject(CandidatesService);
  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly jobId = input.required<string>();
  readonly candidate = input.required<CandidateCard>();

  /** Emits the card returned by the API so the pipeline can move it between columns. */
  readonly changed = output<CandidateCard>();

  /** Optimistic local state; re-syncs whenever the parent passes a new card. */
  protected readonly interested = linkedSignal(() => this.candidate().employerInterested);
  protected readonly pending = signal(false);

  protected readonly label = computed(() => {
    if (this.pending()) {
      return 'Saving…';
    }
    return this.interested() ? 'Interested ✓' : 'Interested';
  });

  protected readonly ariaLabel = computed(() => {
    const who = this.candidate().anonymousLabel;
    return this.interested() ? `Withdraw interest in ${who}` : `Mark ${who} as interested`;
  });

  protected toggle(): void {
    if (this.pending()) {
      return;
    }
    const previous = this.interested();
    const next = !previous;
    const direction: SwipeDirection = next ? 'Right' : 'Left';
    const who = this.candidate().anonymousLabel;

    this.interested.set(next);
    this.pending.set(true);

    this.candidates
      .swipe(this.jobId(), this.candidate().candidateId, direction)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.pending.set(false);
          this.interested.set(updated.employerInterested);
          this.toasts.success(
            updated.employerInterested
              ? `Marked ${who} as interested`
              : `Withdrew interest in ${who}`,
          );
          this.changed.emit(updated);
        },
        error: (err: unknown) => {
          this.pending.set(false);
          this.interested.set(previous);
          this.toasts.error(apiErrorMessage(err, `Could not update ${who}. Please try again.`));
        },
      });
  }
}
