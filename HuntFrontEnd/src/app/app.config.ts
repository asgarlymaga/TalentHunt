import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { credentialsInterceptor } from './core/auth/credentials.interceptor';
import { mockBackendInterceptor } from './core/api/mock-backend.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // Order matters: credentials are attached first, then the mock answers (when enabled).
    provideHttpClient(withInterceptors([credentialsInterceptor, mockBackendInterceptor])),
  ],
};
