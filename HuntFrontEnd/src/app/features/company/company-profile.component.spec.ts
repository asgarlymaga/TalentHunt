import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { mockBackendInterceptor, resetMockBackend } from '../../core/api/mock-backend.interceptor';
import { seedMockDb } from '../../core/api/mock-db';
import { AuthService } from '../../core/auth/auth.service';
import { CompanyProfile } from '../../core/models';
import { CompanyService } from '../../core/services/company.service';
import { ToastService } from '../../core/services/toast.service';
import { CompanyProfileComponent } from './company-profile.component';

describe('CompanyProfileComponent', () => {
  let fixture: ComponentFixture<CompanyProfileComponent>;
  let root: HTMLElement;

  const q = <T extends Element = HTMLElement>(testId: string) =>
    root.querySelector<T & Element>(`[data-testid="${testId}"]`);

  function type(testId: string, value: string): void {
    const input = q<HTMLInputElement>(testId)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  async function render(): Promise<void> {
    fixture = TestBed.createComponent(CompanyProfileComponent);
    root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  }

  async function settle(check: () => void): Promise<void> {
    await vi.waitFor(
      async () => {
        await fixture.whenStable();
        check();
      },
      { timeout: 3000 },
    );
  }

  describe('against the mock backend', () => {
    beforeEach(async () => {
      resetMockBackend(seedMockDb(), 'emp_techcorp');
      TestBed.configureTestingModule({
        providers: [provideHttpClient(withInterceptors([mockBackendInterceptor]))],
      });
      await TestBed.inject(AuthService).ensureLoaded();
    });

    it('loads the profile into the form', async () => {
      await render();
      await settle(() => expect(q('profile-form')).not.toBeNull());

      expect(q<HTMLInputElement>('profile-company-name')!.value).toBe('TechCorp');
      expect(q<HTMLInputElement>('profile-website')!.value).toBe('https://techcorp.example');
      expect(q<HTMLTextAreaElement>('profile-about')!.value).toContain('Consumer apps');
      expect(q<HTMLInputElement>('profile-contact-email')!.value).toBe('hiring@techcorp.example');
      // Nothing changed yet, so there is nothing to save.
      expect(q<HTMLButtonElement>('profile-save')!.disabled).toBe(true);
    });

    it('saves changes, updates the header company name and shows a success toast', async () => {
      const auth = TestBed.inject(AuthService);
      const toast = TestBed.inject(ToastService);
      const save = vi.spyOn(TestBed.inject(CompanyService), 'save');
      await render();
      await settle(() => expect(q('profile-form')).not.toBeNull());

      type('profile-company-name', 'TechCorp Labs');
      type('profile-website', 'techcorp.dev');
      await fixture.whenStable();
      expect(q<HTMLButtonElement>('profile-save')!.disabled).toBe(false);
      q<HTMLButtonElement>('profile-save')!.click();

      await settle(() => expect(auth.user()?.companyName).toBe('TechCorp Labs'));
      expect(save).toHaveBeenCalledWith({
        companyName: 'TechCorp Labs',
        website: 'https://techcorp.dev',
        about: 'Consumer apps for 10M people across the Caucasus.',
        contactEmail: 'hiring@techcorp.example',
      });
      expect(toast.toasts().some((t) => t.kind === 'success' && t.message === 'Company profile saved.')).toBe(true);
      await settle(() => expect(q<HTMLButtonElement>('profile-save')!.disabled).toBe(true));
    });

    it('blocks saving without a company name or contact email', async () => {
      const save = vi.spyOn(TestBed.inject(CompanyService), 'save');
      await render();
      await settle(() => expect(q('profile-form')).not.toBeNull());

      type('profile-company-name', '   ');
      type('profile-contact-email', '');
      await fixture.whenStable();
      q<HTMLButtonElement>('profile-save')!.click();
      await fixture.whenStable();

      expect(q('profile-company-name-error')).not.toBeNull();
      expect(q('profile-contact-email-error')?.textContent).toContain('contact email is required');
      expect(save).not.toHaveBeenCalled();
    });
  });

  describe('with a stubbed CompanyService', () => {
    const profile: CompanyProfile = {
      companyName: 'Stub Co',
      website: '',
      about: '',
      contactEmail: 'jobs@stub.co',
    };
    let companyStub: { get: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn> };

    beforeEach(() => {
      companyStub = { get: vi.fn(), save: vi.fn() };
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), { provide: CompanyService, useValue: companyStub }],
      });
    });

    it('shows an error state with retry when loading fails', async () => {
      companyStub.get.mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 500, error: { status: 500, title: 'Server exploded' } })),
      );
      companyStub.get.mockReturnValueOnce(of(profile));
      await render();
      await settle(() => expect(q('profile-load-error')?.textContent).toContain('Server exploded'));

      q<HTMLButtonElement>('profile-retry')!.click();
      await settle(() => expect(q<HTMLInputElement>('profile-company-name')?.value).toBe('Stub Co'));
      expect(companyStub.get).toHaveBeenCalledTimes(2);
    });

    it('keeps the edits and shows the API error when saving fails', async () => {
      companyStub.get.mockReturnValue(of(profile));
      companyStub.save.mockReturnValue(
        throwError(
          () => new HttpErrorResponse({ status: 400, error: { status: 400, title: 'Bad', detail: 'Nope.' } }),
        ),
      );
      await render();
      await settle(() => expect(q('profile-form')).not.toBeNull());

      type('profile-about', 'We make stubs.');
      await fixture.whenStable();
      q<HTMLButtonElement>('profile-save')!.click();

      await settle(() => expect(q('profile-save-error')?.textContent).toContain('Nope.'));
      expect(q<HTMLTextAreaElement>('profile-about')!.value).toBe('We make stubs.');
    });
  });
});
