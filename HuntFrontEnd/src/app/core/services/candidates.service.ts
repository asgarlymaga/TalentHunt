import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE } from '../api/api.config';
import { CandidateCard, SwipeDirection } from '../models';

/** A job's candidate pipeline. Calls GET /api/jobs/{id}/candidates and POST /api/jobs/{id}/swipe. */
@Injectable({ providedIn: 'root' })
export class CandidatesService {
  private readonly http = inject(HttpClient);

  list(jobId: string): Observable<CandidateCard[]> {
    return this.http.get<CandidateCard[]>(`${API_BASE}/jobs/${encodeURIComponent(jobId)}/candidates`);
  }

  /** Employer swipe: Right = "Interested", Left = withdraw interest. Returns the updated card. */
  swipe(jobId: string, candidateId: string, direction: SwipeDirection): Observable<CandidateCard> {
    return this.http.post<CandidateCard>(`${API_BASE}/jobs/${encodeURIComponent(jobId)}/swipe`, {
      candidateId,
      direction,
    });
  }
}
