import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE } from '../api/api.config';
import { CompanyProfile } from '../models';

/** Company details shown to seekers and used as the CV email destination. Calls GET/POST /api/profile/employer. */
@Injectable({ providedIn: 'root' })
export class CompanyService {
  private readonly http = inject(HttpClient);

  get(): Observable<CompanyProfile> {
    return this.http.get<CompanyProfile>(`${API_BASE}/profile/employer`);
  }

  save(profile: CompanyProfile): Observable<CompanyProfile> {
    return this.http.post<CompanyProfile>(`${API_BASE}/profile/employer`, profile);
  }
}
