import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from '../api/api.config';
import { CurrentUser, LoginRequest, RegisterRequest } from '../models';

/**
 * Holds who is signed in. The JWT itself lives in an HttpOnly cookie that this code can never
 * read (XSS protection), so the app tracks the user returned by the API instead of a token.
 * Calls: POST /api/auth/login, POST /api/auth/register, POST /api/auth/logout, GET /api/auth/me.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly _user = signal<CurrentUser | null>(null);
  private loaded: Promise<CurrentUser | null> | null = null;

  readonly user = this._user.asReadonly();
  readonly isEmployer = computed(() => this._user()?.role === 'Employer');

  /** Resolves the current session once per page load (cookie may already be set). */
  ensureLoaded(): Promise<CurrentUser | null> {
    this.loaded ??= firstValueFrom(this.http.get<CurrentUser>(`${API_BASE}/auth/me`))
      .then((u) => {
        this._user.set(u);
        return u;
      })
      .catch(() => {
        this._user.set(null);
        return null;
      });
    return this.loaded;
  }

  async login(request: LoginRequest): Promise<CurrentUser> {
    const user = await firstValueFrom(this.http.post<CurrentUser>(`${API_BASE}/auth/login`, request));
    this.setUser(user);
    return user;
  }

  async register(request: RegisterRequest): Promise<CurrentUser> {
    const user = await firstValueFrom(this.http.post<CurrentUser>(`${API_BASE}/auth/register`, request));
    this.setUser(user);
    return user;
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post<void>(`${API_BASE}/auth/logout`, {}));
    } finally {
      this.setUser(null);
    }
  }

  /** Lets the company profile page keep the header's company name in sync. */
  updateCompanyName(companyName: string): void {
    const u = this._user();
    if (u) this._user.set({ ...u, companyName });
  }

  private setUser(user: CurrentUser | null): void {
    this._user.set(user);
    this.loaded = Promise.resolve(user);
  }
}
