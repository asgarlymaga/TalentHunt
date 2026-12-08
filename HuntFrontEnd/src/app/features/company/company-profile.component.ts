import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { CompanyProfile } from '../../core/models';
import { CompanyService } from '../../core/services/company.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { normalizeWebsite, websiteValidator } from './website';

export const ABOUT_MAX_LENGTH = 600;

type LoadState = 'loading' | 'ready' | 'error';
type ProfileField = keyof CompanyProfile;

/**
 * Company information seekers see next to every job, plus where application emails are delivered.
 * Calls: GET /api/profile/employer (load) and POST /api/profile/employer (save).
 * Decision it simplifies: "where do applications go and how do candidates see us?" — one short form
 * for the public company details and the CV delivery address, with the header kept in sync on save.
 */
@Component({
  selector: 'app-company-profile',
  imports: [ReactiveFormsModule],
  styleUrl: './company-profile.component.scss',
  template: `
    <header class="page-header">
      <div>
        <h1>Company profile</h1>
        <p class="subtitle">Shown to candidates on every job card you publish.</p>
      </div>
    </header>

    @switch (state()) {
      @case ('loading') {
        <div class="card skeleton" aria-busy="true" data-testid="profile-loading">
          <span class="visually-hidden">Loading company profile…</span>
          <div class="bar w-40"></div>
          <div class="bar"></div>
          <div class="bar w-60"></div>
          <div class="bar tall"></div>
        </div>
      }
      @case ('error') {
        <div class="empty-state" role="alert" data-testid="profile-load-error">
          <p>{{ loadError() }}</p>
          <button type="button" class="btn btn-ghost" (click)="load()" data-testid="profile-retry">Try again</button>
        </div>
      }
      @case ('ready') {
        <div class="layout">
          <form class="card form" [formGroup]="form" (ngSubmit)="save()" novalidate data-testid="profile-form">
            <div class="row-2">
              <div class="field">
                <label for="cp-name">Company name</label>
                <input
                  id="cp-name"
                  class="input"
                  type="text"
                  autocomplete="organization"
                  formControlName="companyName"
                  data-testid="profile-company-name"
                />
                @if (showError('companyName')) {
                  <span class="error" data-testid="profile-company-name-error">Company name is required.</span>
                }
              </div>

              <div class="field">
                <label for="cp-website">Website</label>
                <input
                  id="cp-website"
                  class="input"
                  type="url"
                  inputmode="url"
                  placeholder="techcorp.io"
                  formControlName="website"
                  data-testid="profile-website"
                />
                @if (showError('website')) {
                  <span class="error">Enter a website like techcorp.io.</span>
                }
              </div>
            </div>

            <div class="field">
              <label for="cp-about">About</label>
              <textarea
                id="cp-about"
                class="textarea"
                rows="5"
                [attr.maxlength]="aboutMax"
                formControlName="about"
                data-testid="profile-about"
              ></textarea>
              <span class="hint">
                One or two sentences on what you build and who for. {{ form.controls.about.value.length }}/{{ aboutMax }}
              </span>
            </div>

            <div class="field">
              <label for="cp-contact">Contact email for applications</label>
              <input
                id="cp-contact"
                class="input"
                type="email"
                autocomplete="email"
                formControlName="contactEmail"
                data-testid="profile-contact-email"
              />
              @if (showError('contactEmail')) {
                <span class="error" data-testid="profile-contact-email-error">
                  {{
                    form.controls.contactEmail.hasError('required')
                      ? 'A contact email is required so CVs reach you.'
                      : 'Enter a valid email address.'
                  }}
                </span>
              } @else {
                <span class="hint">Candidates' CVs are emailed here when they apply.</span>
              }
            </div>

            @if (saveError(); as message) {
              <p class="alert" role="alert" data-testid="profile-save-error">{{ message }}</p>
            }

            <div class="actions">
              <button
                type="button"
                class="btn btn-ghost"
                [disabled]="saving() || form.pristine"
                (click)="discard()"
                data-testid="profile-discard"
              >
                Discard changes
              </button>
              <button
                type="submit"
                class="btn btn-primary"
                [disabled]="saving() || form.pristine"
                data-testid="profile-save"
              >
                {{ saving() ? 'Saving…' : 'Save profile' }}
              </button>
            </div>
          </form>

          <aside class="card note">
            <h2>Why this matters</h2>
            <p>Candidates see your company name and website on the job card before they swipe.</p>
            <p class="muted">
              Applications arrive at your contact email with the CV attached, so keep it pointed at an inbox
              someone reads.
            </p>
          </aside>
        </div>
      }
    }
  `,
})
export class CompanyProfileComponent {
  private readonly company = inject(CompanyService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly aboutMax = ABOUT_MAX_LENGTH;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    companyName: ['', [Validators.required, Validators.pattern(/\S/)]],
    website: ['', websiteValidator],
    about: ['', Validators.maxLength(ABOUT_MAX_LENGTH)],
    contactEmail: ['', [Validators.required, Validators.email]],
  });

  protected readonly state = signal<LoadState>('loading');
  protected readonly loadError = signal('');
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly submitted = signal(false);

  /** Last profile the server confirmed; "Discard changes" returns to it. */
  private readonly saved = signal<CompanyProfile | null>(null);

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.state.set('loading');
    try {
      const profile = await firstValueFrom(this.company.get());
      this.applyProfile(profile);
      this.state.set('ready');
    } catch (err) {
      const message = apiErrorMessage(err, 'Could not load your company profile.');
      this.loadError.set(message);
      this.state.set('error');
      this.toast.error(message);
    }
  }

  protected showError(name: ProfileField): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  protected discard(): void {
    const profile = this.saved();
    if (profile) this.applyProfile(profile);
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    const v = this.form.getRawValue();
    const body: CompanyProfile = {
      companyName: v.companyName.trim(),
      website: normalizeWebsite(v.website),
      about: v.about.trim(),
      contactEmail: v.contactEmail.trim(),
    };
    try {
      const profile = await firstValueFrom(this.company.save(body));
      this.applyProfile(profile);
      this.auth.updateCompanyName(profile.companyName);
      this.toast.success('Company profile saved.');
    } catch (err) {
      const message = apiErrorMessage(err, 'Could not save your company profile.');
      this.saveError.set(message);
      this.toast.error(message);
    } finally {
      this.saving.set(false);
    }
  }

  private applyProfile(profile: CompanyProfile): void {
    this.saved.set(profile);
    this.submitted.set(false);
    this.form.reset({
      companyName: profile.companyName ?? '',
      website: profile.website ?? '',
      about: profile.about ?? '',
      contactEmail: profile.contactEmail ?? '',
    });
  }
}
