import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { mockBackendInterceptor, resetMockBackend } from '../../core/api/mock-backend.interceptor';
import { DEMO_EMPLOYER, seedMockDb } from '../../core/api/mock-db';
import { AuthService } from '../../core/auth/auth.service';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let root: HTMLElement;

  const q = <T extends Element = HTMLElement>(testId: string) =>
    root.querySelector<T & Element>(`[data-testid="${testId}"]`);

  function type(testId: string, value: string): void {
    const input = q<HTMLInputElement>(testId)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  async function submit(): Promise<void> {
    q<HTMLButtonElement>('register-submit')!.click();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    resetMockBackend(seedMockDb(), null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([mockBackendInterceptor])), provideRouter([])],
    });
    fixture = TestBed.createComponent(RegisterComponent);
    root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('shows required-field errors and does not call the API when submitted empty', async () => {
    const spy = vi.spyOn(TestBed.inject(AuthService), 'register');
    await submit();

    expect(q('register-company-error')?.textContent).toContain('Company name is required.');
    expect(q('register-email-error')?.textContent).toContain('Email is required.');
    expect(q('register-password-error')?.textContent).toContain('Password is required.');
    // Website is optional.
    expect(q('register-website-error')).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a password shorter than 8 characters, an invalid email and an invalid website', async () => {
    const spy = vi.spyOn(TestBed.inject(AuthService), 'register');
    type('register-company', 'Acme');
    type('register-email', 'not-an-email');
    type('register-password', 'short1');
    type('register-website', 'not a site');
    await submit();

    expect(q('register-email-error')?.textContent).toContain('Enter a valid email address.');
    expect(q('register-password-error')?.textContent).toContain('at least 8 characters');
    expect(q('register-website-error')).not.toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it('registers the company and navigates to /jobs', async () => {
    const auth = TestBed.inject(AuthService);
    const spy = vi.spyOn(auth, 'register');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    type('register-company', '  Acme Labs ');
    type('register-website', 'acme.dev');
    type('register-email', 'hr@acme.dev');
    type('register-password', 'Password123!');
    await submit();

    expect(spy).toHaveBeenCalledWith({
      email: 'hr@acme.dev',
      password: 'Password123!',
      companyName: 'Acme Labs',
      website: 'https://acme.dev',
    });
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/jobs'), { timeout: 3000 });
    expect(auth.user()?.companyName).toBe('Acme Labs');
  });

  it('shows the API error when the email is already registered', async () => {
    type('register-company', 'Copycat');
    type('register-email', DEMO_EMPLOYER.email);
    type('register-password', 'Password123!');
    await submit();

    await vi.waitFor(
      async () => {
        await fixture.whenStable();
        expect(q('register-error')?.textContent).toContain('An account with this email already exists.');
      },
      { timeout: 3000 },
    );
  });
});
