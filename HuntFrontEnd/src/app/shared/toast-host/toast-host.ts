import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

/** Renders ToastService messages. Calls no endpoint; gives recruiters feedback that an action landed. */
@Component({
  selector: 'app-toast-host',
  template: `
    <div class="toasts" aria-live="polite" aria-atomic="false">
      @for (t of toasts.toasts(); track t.id) {
        <div class="toast" [class]="'toast toast-' + t.kind" role="status" data-testid="toast">
          <span>{{ t.message }}</span>
          <button type="button" class="close" (click)="toasts.dismiss(t.id)" aria-label="Dismiss">×</button>
        </div>
      }
    </div>
  `,
  styles: `
    .toasts {
      position: fixed;
      right: var(--gutter);
      bottom: var(--space-6);
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      z-index: 100;
      max-width: min(360px, calc(100vw - 2 * var(--gutter)));
    }
    .toast {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius);
      background: var(--ink);
      color: var(--bone);
      box-shadow: var(--shadow-lg);
      font-size: 0.9rem;
    }
    .toast span { flex: 1; }
    .toast-success { background: var(--forest); }
    .toast-error { background: var(--clay); }
    .close {
      background: none;
      border: 0;
      color: inherit;
      font-size: 1.2rem;
      line-height: 1;
      cursor: pointer;
    }
  `,
})
export class ToastHost {
  protected readonly toasts = inject(ToastService);
}
