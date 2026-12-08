import { HttpErrorResponse } from '@angular/common/http';
import { ApiProblem } from '../models';

/** Turns an API failure into one sentence a recruiter can act on. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return 'Cannot reach the server. Check your connection and try again.';
    }
    const problem = err.error as Partial<ApiProblem> | null;
    if (problem && typeof problem === 'object') {
      return problem.detail || problem.title || fallback;
    }
  }
  return fallback;
}
