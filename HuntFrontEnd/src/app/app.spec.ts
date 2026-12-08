import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { mockBackendInterceptor, resetMockBackend } from './core/api/mock-backend.interceptor';
import { seedMockDb } from './core/api/mock-db';

describe('App shell', () => {
  beforeEach(async () => {
    resetMockBackend(seedMockDb(), null);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([mockBackendInterceptor]))],
    }).compileComponents();
  });

  it('hides the navigation when nobody is signed in', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.topbar')).toBeNull();
  });
});
