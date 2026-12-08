# Stackt employer dashboard (HuntAdmin)

The recruiter-facing frontend for Stackt. Employers use it to post job vacancies, preview them as
seekers see them on the mobile app, and work a three-column candidate pipeline (Right-swiped, Matched,
Applied) that hides candidate names.

Built with Angular 22: standalone components, signals for state, typed Reactive Forms, and custom
SCSS that uses the mobile app's palette (bone, ink, forest, clay). It has no Angular Material and no NgModules.
The specification is in [`front.md`](./front.md).

## Setup

You need Node.js `^22.22.3`, `^24.15.0` or `>=26` (Angular 22's supported range) and npm.

```bash
npm install
```

## Run the app

```bash
npm start          # same as: npx ng serve
```

Open `http://localhost:4200/`. The app reloads whenever you save a source file.

### Demo login

| Email                  | Password       |
| ---------------------- | -------------- |
| `recruiter@techcorp.io` | `Password123!` |

The login page also has a **Use demo** button that fills these in. The demo company (TechCorp) has
three jobs. `job_1` (Senior Flutter Developer) has five mock candidates spread over all three pipeline
columns, and two of them have CVs: one Generated and one Uploaded.

### In-browser mock API

HuntBackEnd does not implement the `/api` endpoints yet, so every `/api` request is answered in the browser
by `mockBackendInterceptor` (`src/app/core/api/mock-backend.interceptor.ts`, data in `mock-db.ts`):

- Jobs and candidates you create or change are kept in `localStorage` (`hunt-admin.mock-db.v1`), so they
  survive a reload. Clear site data to go back to the seed data.
- The mock "session" is kept in `sessionStorage`. It stands in for the JWT HttpOnly cookie the real API will set.
- CV links point at the sample PDFs in `public/mock-cvs/`.

When the real API is running, set `USE_MOCK_BACKEND = false` in
[`src/app/core/api/api.config.ts`](./src/app/core/api/api.config.ts). Requests then go to `API_BASE` (`/api`)
with credentials, so the backend's HttpOnly cookie is sent.

## Build

```bash
npx ng build       # production build into dist/hunt-admin
```

## Unit tests

```bash
npm test -- --watch=false     # same as: npx ng test --watch=false
```

Unit tests use **Vitest** with jsdom, which is the Angular 22 default test runner. `front.md` names Karma/Jasmine,
but Angular no longer uses Karma by default. The specs use `describe`/`it`/`expect` and `TestBed` as before, with
`vi.fn()` in place of Jasmine spies. The tests front.md requires are in:

- `src/app/features/jobs/job-form.component.spec.ts`: Submit is disabled with no skills and enabled once one is added.
- `src/app/features/pipeline/candidate-pipeline.component.spec.ts`: the CV link has the right Generated/Uploaded
  label, and the skills overlap percentage is correct.
- `src/app/features/pipeline/employer-swipe-action.spec.ts`: clicking "Interested" calls the API and shows feedback.

## End-to-end tests

```bash
npm run e2e        # runs: playwright test
```

The test uses [Playwright](https://playwright.dev/) and is in `e2e/employer-journey.spec.ts`. It clears storage so
it starts from seed data, then:

1. logs in with the demo account
2. fills a new job at `/jobs/new` (title, pitch, 3 skills, salary range, experience level)
3. checks the "Preview candidate's card" output
4. submits the job
5. opens `/jobs/job_1/candidates` and checks the three columns
6. expands an Applied card and opens its labelled CV link
7. clicks "Interested" and checks the button state, the toast and that the card moved to Matched

`playwright.config.ts` starts `ng serve --port 4300` on its own (or reuses one already running there). It uses the
installed **Microsoft Edge** (`channel: 'msedge'`), so you do not need `npx playwright install`. To use another
browser, change `use.channel`, or remove it and run `npx playwright install chromium`.
Failure traces and screenshots are saved to `test-results/`.
