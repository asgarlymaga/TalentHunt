import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, delay, of, throwError } from 'rxjs';
import {
  ApiProblem,
  CandidateCard,
  CompanyProfile,
  CurrentUser,
  EmployerSwipeRequest,
  JobPosting,
  JobPostingInput,
  LoginRequest,
  RegisterRequest,
} from '../models';
import { API_BASE, USE_MOCK_BACKEND } from './api.config';
import { MockDbState, loadMockDb, saveMockDb } from './mock-db';

const SESSION_KEY = 'hunt-admin.mock-session';
const LATENCY_MS = 250;

let db: MockDbState | null = null;

function state(): MockDbState {
  db ??= loadMockDb();
  return db;
}

/** Replace the in-memory database (used by unit tests to start from known data). */
export function resetMockBackend(next: MockDbState, sessionUserId: string | null = null): void {
  db = next;
  setSession(sessionUserId);
}

// The real API keeps the session in an HttpOnly cookie the browser JS cannot read.
// The mock imitates that with sessionStorage, hidden behind this module.
function getSession(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return memorySession;
  }
}
let memorySession: string | null = null;
function setSession(userId: string | null): void {
  memorySession = userId;
  try {
    if (userId) sessionStorage.setItem(SESSION_KEY, userId);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

function ok<T>(body: T, status = 200): Observable<HttpEvent<T>> {
  return of(new HttpResponse<T>({ status, body })).pipe(delay(LATENCY_MS));
}

function fail(req: HttpRequest<unknown>, status: number, title: string, detail?: string): Observable<never> {
  const problem: ApiProblem = { status, title, detail };
  return throwError(
    () => new HttpErrorResponse({ status, statusText: title, error: problem, url: req.urlWithParams }),
  ).pipe(delay(LATENCY_MS)) as Observable<never>;
}

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Answers every /api request in the browser while HuntBackEnd has no endpoints.
 * Routes and payloads follow back.md so the real API can replace it without UI changes.
 */
export const mockBackendInterceptor: HttpInterceptorFn = (req, next) => {
  if (!USE_MOCK_BACKEND || !req.url.startsWith(API_BASE)) {
    return next(req);
  }
  return handle(req);
};

function handle(req: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const path = req.url.slice(API_BASE.length).split('?')[0];
  const m = req.method;
  const s = state();

  // --- Auth -------------------------------------------------------------
  if (m === 'POST' && path === '/auth/login') {
    const body = req.body as LoginRequest;
    const account = s.accounts.find((a) => a.user.email.toLowerCase() === body.email?.trim().toLowerCase());
    if (!account || account.password !== body.password) {
      return fail(req, 401, 'Invalid credentials', 'Email or password is incorrect.');
    }
    if (account.user.role !== 'Employer') {
      return fail(req, 403, 'Forbidden', 'Only employer accounts can use the recruiter dashboard.');
    }
    setSession(account.user.id);
    return ok<CurrentUser>(account.user);
  }

  if (m === 'POST' && path === '/auth/register') {
    const body = req.body as RegisterRequest;
    const email = body.email?.trim().toLowerCase();
    if (!email || !body.password || !body.companyName?.trim()) {
      return fail(req, 400, 'Validation failed', 'Email, password and company name are required.');
    }
    if (s.accounts.some((a) => a.user.email.toLowerCase() === email)) {
      return fail(req, 409, 'Email already registered', 'An account with this email already exists.');
    }
    const user: CurrentUser = { id: newId('emp'), email, role: 'Employer', companyName: body.companyName.trim() };
    s.accounts.push({
      user,
      password: body.password,
      company: { companyName: user.companyName!, website: body.website?.trim() ?? '', about: '', contactEmail: email },
    });
    s.jobs[user.id] = [];
    saveMockDb(s);
    setSession(user.id);
    return ok<CurrentUser>(user, 201);
  }

  if (m === 'POST' && path === '/auth/logout') {
    setSession(null);
    return ok<null>(null, 204);
  }

  // Everything below requires a session.
  const account = s.accounts.find((a) => a.user.id === getSession());
  if (!account) {
    return fail(req, 401, 'Unauthorized', 'Sign in to continue.');
  }
  const userId = account.user.id;

  if (m === 'GET' && path === '/auth/me') {
    return ok<CurrentUser>(account.user);
  }

  // --- Company profile ------------------------------------------------------
  if (path === '/profile/employer') {
    if (m === 'GET') {
      return ok<CompanyProfile>(account.company);
    }
    if (m === 'POST' || m === 'PUT') {
      const body = req.body as CompanyProfile;
      if (!body.companyName?.trim()) {
        return fail(req, 400, 'Validation failed', 'Company name is required.');
      }
      account.company = { ...body, companyName: body.companyName.trim() };
      account.user = { ...account.user, companyName: account.company.companyName };
      saveMockDb(s);
      return ok<CompanyProfile>(account.company);
    }
  }

  // --- Jobs -------------------------------------------------------------------
  const jobs = (s.jobs[userId] ??= []);

  if (path === '/jobs') {
    if (m === 'GET') {
      const list = jobs
        .map((j) => ({ ...j, candidateCount: s.candidates[j.id]?.length ?? 0 }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return ok<JobPosting[]>(list);
    }
    if (m === 'POST') {
      const input = req.body as JobPostingInput;
      const invalid = validateJob(input);
      if (invalid) return fail(req, 400, 'Validation failed', invalid);
      const job: JobPosting = { ...input, id: newId('job'), createdAt: new Date().toISOString(), candidateCount: 0 };
      jobs.push(job);
      s.candidates[job.id] = [];
      saveMockDb(s);
      return ok<JobPosting>(job, 201);
    }
  }

  const jobMatch = /^\/jobs\/([^/]+)(\/candidates|\/swipe)?$/.exec(path);
  if (jobMatch) {
    const jobId = decodeURIComponent(jobMatch[1]);
    const sub = jobMatch[2];
    const index = jobs.findIndex((j) => j.id === jobId);
    if (index < 0) {
      // Ownership check: another employer's job looks the same as a missing one.
      return fail(req, 404, 'Job not found');
    }
    const job = jobs[index];

    if (!sub && m === 'GET') {
      return ok<JobPosting>({ ...job, candidateCount: s.candidates[job.id]?.length ?? 0 });
    }
    if (!sub && m === 'PUT') {
      const input = req.body as JobPostingInput;
      const invalid = validateJob(input);
      if (invalid) return fail(req, 400, 'Validation failed', invalid);
      jobs[index] = { ...job, ...input, id: job.id, createdAt: job.createdAt };
      saveMockDb(s);
      return ok<JobPosting>({ ...jobs[index], candidateCount: s.candidates[job.id]?.length ?? 0 });
    }
    if (sub === '/candidates' && m === 'GET') {
      const list = [...(s.candidates[job.id] ?? [])].sort((a, b) => b.compatibilityScore - a.compatibilityScore);
      return ok<CandidateCard[]>(list);
    }
    if (sub === '/swipe' && m === 'POST') {
      const body = req.body as EmployerSwipeRequest;
      const list = s.candidates[job.id] ?? [];
      const ci = list.findIndex((c) => c.candidateId === body.candidateId);
      if (ci < 0) return fail(req, 404, 'Candidate not found');
      const interested = body.direction === 'Right';
      const current = list[ci];
      let stage = current.stage;
      if (stage !== 'Applied') {
        stage = interested ? 'Matched' : 'RightSwiped';
      }
      list[ci] = { ...current, employerInterested: interested, stage };
      saveMockDb(s);
      return ok<CandidateCard>(list[ci]);
    }
  }

  return fail(req, 404, 'Not found', `${m} ${req.url} is not handled by the mock backend.`);
}

function validateJob(input: JobPostingInput | null): string | null {
  if (!input) return 'Body is required.';
  if (!input.title?.trim()) return 'Title is required.';
  if (!input.oneLinePitch?.trim()) return 'One-line pitch is required.';
  if (!Array.isArray(input.requiredSkills) || input.requiredSkills.length === 0) {
    return 'At least one required skill is needed.';
  }
  if (!(input.salaryMin >= 0) || !(input.salaryMax >= input.salaryMin)) {
    return 'Salary range is invalid.';
  }
  return null;
}
