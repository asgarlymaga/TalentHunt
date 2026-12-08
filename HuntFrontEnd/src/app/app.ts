import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { ToastService } from './core/services/toast.service';
import { apiErrorMessage } from './core/utils/api-error';
import { ToastHost } from './shared/toast-host/toast-host';

/**
 * App shell: top bar with navigation for signed-in employers, and the toast outlet.
 * Calls POST /api/auth/logout; keeps navigation to the three places a recruiter works.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastHost],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  constructor() {
    void this.auth.ensureLoaded();
  }

  protected async logout(): Promise<void> {
    try {
      await this.auth.logout();
    } catch (err) {
      // Local session is already cleared by AuthService; still leave the protected page.
      this.toasts.error(apiErrorMessage(err, 'Could not sign out cleanly.'));
    } finally {
      await this.router.navigate(['/login']);
    }
  }
}
