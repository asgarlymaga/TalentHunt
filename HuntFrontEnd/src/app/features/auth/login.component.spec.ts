import { Component } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { mockBackendInterceptor, resetMockBackend } from '../../core/api/mock-backend.interceptor';
import { DEMO_EMPLOYER, seedMockDb } from '../../core/api/mock-db';
import { AuthService } from '../../core/auth/auth.service';
import { LoginComponent, safeReturnUrl } from './login.component';

@Component({ template: '<p>landing</p>' })
class LandingStub {}

function type(root: HTMLElement, testId: string, value: string): void {
  const input = root.querySelector<HTMLInputElement>(`[data-testid="${testId}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

async function signIn(url: string, email: string, password: string) {
  const harness = await RouterTestingHarness.create(url);
  const root = harness.routeNativeElement!;
  type(root, 'login-email', email);
  type(root, 'login-password', password);
  root.querySelector<HTMLButtonElement>('[data-testid="login-submit"]')!.click();
  return harness;
}

describe('LoginComponent', () => {
  beforeEach(() => {
    resetMockBackend(seedMockDb(), null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([mockBackendInterceptor])),
        provideRouter([
          { path: 'login', component: LoginComponent },
          { path: 'jobs', component: LandingStub },
          { path: 'jobs/:id/candidates', component: LandingStub },
        ]),
      ],
    });
  });

  it('shows the demo credentials hint', async () => {
    const harness = await RouterTestingHarness.create('/login');
    const hint = harness.routeNativeElement!.querySelector('[data-testid="demo-hint"]');
    expect(hint?.textContent).toContain(DEMO_EMPLOYER.email);
  });

  it('shows an error and stays on /login when the credentials are wrong', async () => {
    const harness = await signIn('/login', DEMO_EMPLOYER.email, 'wrong-password');
    const router = TestBed.inject(Router);

    await vi.waitFor(
      async () => {
        await harness.fixture.whenStable();
        const error = harness.routeNativeElement!.querySelector('[data-testid="login-error"]');
        expect(error?.textContent).toContain('Email or password is incorrect.');
      },
      { timeout: 3000 },
    );
    expect(router.url).toBe('/login');
    expect(TestBed.inject(AuthService).user()).toBeNull();
    expect(
      harness.routeNativeElement!.querySelector<HTMLButtonElement>('[data-testid="login-submit"]')!.disabled,
    ).toBe(false);
  });

  it('does not call the API when the form is empty', async () => {
    const auth = TestBed.inject(AuthService);
    const spy = vi.spyOn(auth, 'login');
    const harness = await RouterTestingHarness.create('/login');
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('[data-testid="login-submit"]')!.click();
    await harness.fixture.whenStable();

    expect(spy).not.toHaveBeenCalled();
    expect(harness.routeNativeElement!.textContent).toContain('Email is required.');
  });

  it('navigates to /jobs after a successful sign-in', async () => {
    await signIn('/login', DEMO_EMPLOYER.email, DEMO_EMPLOYER.password);
    const router = TestBed.inject(Router);

    await vi.waitFor(() => expect(router.url).toBe('/jobs'), { timeout: 3000 });
    expect(TestBed.inject(AuthService).user()?.companyName).toBe('TechCorp');
  });

  it('navigates to the returnUrl query param after a successful sign-in', async () => {
    await signIn('/login?returnUrl=%2Fjobs%2Fjob_1%2Fcandidates', DEMO_EMPLOYER.email, DEMO_EMPLOYER.password);
    const router = TestBed.inject(Router);

    await vi.waitFor(() => expect(router.url).toBe('/jobs/job_1/candidates'), { timeout: 3000 });
  });
});

describe('safeReturnUrl', () => {
  it('only follows in-app paths', () => {
    expect(safeReturnUrl(null)).toBe('/jobs');
    expect(safeReturnUrl('https://evil.example')).toBe('/jobs');
    expect(safeReturnUrl('//evil.example')).toBe('/jobs');
    expect(safeReturnUrl('/login')).toBe('/jobs');
    expect(safeReturnUrl('/profile')).toBe('/profile');
  });
});
