import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE } from '../api/api.config';
import { JobPosting, JobPostingInput } from '../models';

/** Vacancy CRUD for the signed-in employer. Calls GET/POST /api/jobs and GET/PUT /api/jobs/{id}. */
@Injectable({ providedIn: 'root' })
export class JobsService {
  private readonly http = inject(HttpClient);

  list(): Observable<JobPosting[]> {
    return this.http.get<JobPosting[]>(`${API_BASE}/jobs`);
  }

  get(id: string): Observable<JobPosting> {
    return this.http.get<JobPosting>(`${API_BASE}/jobs/${encodeURIComponent(id)}`);
  }

  create(input: JobPostingInput): Observable<JobPosting> {
    return this.http.post<JobPosting>(`${API_BASE}/jobs`, input);
  }

  update(id: string, input: JobPostingInput): Observable<JobPosting> {
    return this.http.put<JobPosting>(`${API_BASE}/jobs/${encodeURIComponent(id)}`, input);
  }
}
