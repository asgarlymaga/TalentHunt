import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'jobs' },
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Sign in · Stackt Recruiter',
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    title: 'Create company · Stackt Recruiter',
    loadComponent: () => import('./features/auth/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'jobs',
    canActivate: [authGuard],
    title: 'Jobs · Stackt Recruiter',
    loadComponent: () => import('./features/jobs/job-list.component').then((m) => m.JobListComponent),
  },
  {
    path: 'jobs/new',
    canActivate: [authGuard],
    title: 'New job · Stackt Recruiter',
    loadComponent: () => import('./features/jobs/job-form.component').then((m) => m.JobFormComponent),
  },
  {
    path: 'jobs/:id/edit',
    canActivate: [authGuard],
    title: 'Edit job · Stackt Recruiter',
    loadComponent: () => import('./features/jobs/job-form.component').then((m) => m.JobFormComponent),
  },
  {
    path: 'jobs/:id/candidates',
    canActivate: [authGuard],
    title: 'Candidates · Stackt Recruiter',
    loadComponent: () =>
      import('./features/pipeline/candidate-pipeline.component').then((m) => m.CandidatePipelineComponent),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    title: 'Company profile · Stackt Recruiter',
    loadComponent: () =>
      import('./features/company/company-profile.component').then((m) => m.CompanyProfileComponent),
  },
  { path: '**', redirectTo: 'jobs' },
];
