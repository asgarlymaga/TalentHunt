import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { USE_MOCK_BACKEND } from '../../core/api/api.config';
import { DEMO_EMPLOYER } from '../../core/api/mock-db';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/utils/api-error';

/** Only same-app paths are followed after sign-in, so a crafted link cannot bounce users off-site. */
export function safeReturnUrl(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return '/jobs';
  }
  return raw.startsWith('/login') || raw.startsWith('/register') ? '/jobs' : raw;
}

/**
 * Employer sign-in.
 * Calls: POST /api/auth/login (the API sets the HttpOnly JWT cookie on success).
 * Decision it simplifies: "get me back to what I was doing" — after signing in the recruiter lands on
 * the page they originally asked for (returnUrl), or their job list.
 */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: './auth-card.scss',
  template: `
    <section class="auth" aria-labelledby="login-title">
      <a class="wordmark" routerLink="/login" aria-label="Stackt">Stackt<span class="dot">.</span></a>
      <p class="tagline">Recruiter dashboard</p>

      <div class="card">
        <h1 id="login-title">Sign in</h1>
        <p class="lede">Review who swiped right on your roles.</p>

        <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate data-testid="login-form">
          <div class="field">
            <label for="login-email">Work email</label>
            <input
              id="login-email"
              class="input"
              type="email"
              autocomplete="username"
              formControlName="email"
              data-testid="login-email"
            />
            @if (showError('email')) {
              <span class="error">
                {{ form.controls.email.hasError('required') ? 'Email is required.' : 'Enter a valid email address.' }}
              </span>
            }
          </div>

          <div class="field">
            <label for="login-password">Password</label>
            <input
              id="login-password"
              class="input"
              type="password"
              autocomplete="current-password"
              formControlName="password"
              data-testid="login-password"
            />
            @if (showError('password')) {
              <span class="error">Password is required.</span>
            }
          </div>

          @if (error(); as message) {
            <p class="alert" role="alert" data-testid="login-error">{{ message }}</p>
          }

          <button type="submit" class="btn btn-primary submit" [disabled]="submitting()" data-testid="login-submit">
            {{ submitting() ? 'Signing in…' : 'Sign in' }}
          </button>
        </form>

        @if (showDemo) {
          <div class="demo" data-testid="demo-hint">
            <p>
              Demo account (mock backend):<br />
              <code>{{ demo.email }}</code> / <code>{{ demo.password }}</code>
            </p>
            <button type="button" class="btn btn-ghost btn-sm" (click)="fillDemo()" data-testid="login-fill-demo">
              Use demo
            </button>
          </div>
        }

        <p class="switch">New to Stackt? <a routerLink="/register" data-testid="login-register-link">Create a company account</a></p>
      </div>
    </section>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly showDemo = USE_MOCK_BACKEND;
  protected readonly demo = DEMO_EMPLOYER;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal<string | null>(null);

  protected showError(name: 'email' | 'password'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  protected fillDemo(): void {
    this.form.setValue({ email: this.demo.email, password: this.demo.password });
    this.error.set(null);
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid || this.submitting()) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    try {
      const { email, password } = this.form.getRawValue();
      await this.auth.login({ email: email.trim(), password });
      const returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
      await this.router.navigateByUrl(returnUrl);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'Could not sign in. Please try again.'));
    } finally {
      this.submitting.set(false);
    }
  }
}
