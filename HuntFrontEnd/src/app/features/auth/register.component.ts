import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { normalizeWebsite, websiteValidator } from '../company/website';

export const MIN_PASSWORD_LENGTH = 8;

type RegisterField = 'email' | 'password' | 'companyName' | 'website';

/**
 * Company profile creation: one form creates the employer account and its company in one step.
 * Calls: POST /api/auth/register (the API sets the HttpOnly JWT cookie on success).
 * Decision it simplifies: "is it worth signing up?" — only the four fields needed to post a first job
 * are asked for; everything else (about, contact email) can be filled in later on /profile.
 */
@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: './auth-card.scss',
  template: `
    <section class="auth" aria-labelledby="register-title">
      <a class="wordmark" routerLink="/login" aria-label="Stackt">Stackt<span class="dot">.</span></a>
      <p class="tagline">Recruiter dashboard</p>

      <div class="card">
        <h1 id="register-title">Create your company</h1>
        <p class="lede">Post your first role in a couple of minutes.</p>

        <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate data-testid="register-form">
          <div class="field">
            <label for="reg-company">Company name</label>
            <input
              id="reg-company"
              class="input"
              type="text"
              autocomplete="organization"
              formControlName="companyName"
              data-testid="register-company"
            />
            @if (showError('companyName')) {
              <span class="error" data-testid="register-company-error">Company name is required.</span>
            }
          </div>

          <div class="field">
            <label for="reg-website">Website <span class="muted">(optional)</span></label>
            <input
              id="reg-website"
              class="input"
              type="url"
              inputmode="url"
              autocomplete="url"
              placeholder="techcorp.io"
              formControlName="website"
              data-testid="register-website"
            />
            @if (showError('website')) {
              <span class="error" data-testid="register-website-error">Enter a website like techcorp.io.</span>
            }
          </div>

          <div class="field">
            <label for="reg-email">Work email</label>
            <input
              id="reg-email"
              class="input"
              type="email"
              autocomplete="email"
              formControlName="email"
              data-testid="register-email"
            />
            @if (showError('email')) {
              <span class="error" data-testid="register-email-error">
                {{ form.controls.email.hasError('required') ? 'Email is required.' : 'Enter a valid email address.' }}
              </span>
            }
          </div>

          <div class="field">
            <label for="reg-password">Password</label>
            <input
              id="reg-password"
              class="input"
              type="password"
              autocomplete="new-password"
              formControlName="password"
              data-testid="register-password"
            />
            @if (showError('password')) {
              <span class="error" data-testid="register-password-error">
                {{
                  form.controls.password.hasError('required')
                    ? 'Password is required.'
                    : 'Use at least ' + minPassword + ' characters.'
                }}
              </span>
            } @else {
              <span class="hint">At least {{ minPassword }} characters.</span>
            }
          </div>

          @if (error(); as message) {
            <p class="alert" role="alert" data-testid="register-error">{{ message }}</p>
          }

          <button
            type="submit"
            class="btn btn-primary submit"
            [disabled]="submitting()"
            data-testid="register-submit"
          >
            {{ submitting() ? 'Creating account…' : 'Create account' }}
          </button>
        </form>

        <p class="switch">Already have an account? <a routerLink="/login" data-testid="register-login-link">Sign in</a></p>
      </div>
    </section>
  `,
})
export class RegisterComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly minPassword = MIN_PASSWORD_LENGTH;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    companyName: ['', [Validators.required, Validators.pattern(/\S/)]],
    website: ['', websiteValidator],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH)]],
  });

  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal<string | null>(null);

  protected showError(name: RegisterField): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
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
      const v = this.form.getRawValue();
      const user = await this.auth.register({
        email: v.email.trim(),
        password: v.password,
        companyName: v.companyName.trim(),
        website: normalizeWebsite(v.website),
      });
      this.toast.success(`Welcome to Stackt, ${user.companyName ?? v.companyName.trim()}.`);
      await this.router.navigateByUrl('/jobs');
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'Could not create your account. Please try again.'));
    } finally {
      this.submitting.set(false);
    }
  }
}
