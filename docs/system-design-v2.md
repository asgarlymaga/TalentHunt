# Stackt — System Design v2

Nov 11, 2026 · @Mahammad Asgarli

## 1. Scope and goals

Stackt V1 is a two-sided job-matching product: a Seeker swipes on jobs ranked by fit, a right-swipe sends their CV, and HR swipes back on ranked applicants to create a match. This version is designed from scratch and replaces the earlier design and mockup.

| Item | V1 decision |
| --- | --- |
| Target scale | 10,000 registered users, about 2,000 daily active |
| Roles | Seeker and HR |
| Clients | Flutter mobile and Angular web, one shared REST API |
| Backend | ASP.NET Core modular monolith plus one worker process |
| Learning goals built in | Redis (feed cache, swipe limit), RabbitMQ (email, CV, notifications), Docker (whole stack in compose) |
| Out of V1 | AI-tailored CV per job, in-app chat, push notifications, payments |

The design is deliberately one deployable API, not microservices. At this scale a monolith is easier to build and debug alone, and the module boundaries below let you split a service out later.

## 2. Roles and core flows

A match needs two right-swipes: the Seeker applies by swiping right on a job, and HR shortlists by swiping right on the applicant.

**Seeker**

1. Registers, picks the Seeker role, fills title, seniority, city, work mode and skills.
2. Gets a generated CV from the profile, or uploads their own, and marks one as default.
3. Opens the feed: job cards ordered by match score, then by date.
4. Swipes left to skip or right to apply. A right-swipe creates an application and emails the chosen CV to the employer.
5. Follows each application in the Applied list: Sent, Viewed, Matched or Declined.
6. Sees a match screen when HR shortlists them, with the employer's contact details.

**HR**

1. Registers, picks the HR role, creates or joins a company.
2. Posts a job with title, seniority, location, work mode and weighted skills.
3. Receives each applicant's CV by email and sees applicants in the app, ranked by fit.
4. Swipes right to shortlist (creates the match) or left to pass.
5. Closes the job when it is filled.

## 3. Architecture

Two processes share one codebase: the API handles requests, and the worker handles everything that can wait.

```mermaid
flowchart LR
    M[Flutter mobile] --> API
    W[Angular web] --> API
    API[Stackt.Api<br/>ASP.NET Core] --> DB[(PostgreSQL)]
    API --> R[(Redis)]
    API --> S[(MinIO / S3)]
    DB -- outbox_messages --> WK[Stackt.Worker]
    WK <--> MQ[[RabbitMQ<br/>stackt.events]]
    WK --> DB
    WK --> S
    WK --> SMTP[SMTP / Mailpit]
```

The API never talks to RabbitMQ or SMTP. It writes an outbox row in the same transaction as the business data, and the worker publishes and consumes from there.

| Module | Owns |
| --- | --- |
| Identity | Users, roles, tokens |
| Profiles | Seeker profiles, HR profiles, companies, skills |
| Jobs | Job posts and their skills |
| Matching | Score calculation and feed building |
| Swipes | Swipes, daily limit, applications, HR decisions |
| CVs | Upload, generation, storage, delete |
| Notifications | In-app notifications and email templates |

Each module is a folder with its own endpoints, services and entities, and modules call each other only through interfaces. In the solution that means four projects: `Stackt.Api`, `Stackt.Worker`, `Stackt.Core` (modules and domain) and `Stackt.Infrastructure` (EF Core, Redis, RabbitMQ, storage).

## 4. Data model

The relational database is the single source of truth; Redis holds only data that can be rebuilt from it. All ids are GUIDs and all timestamps are UTC.

| Table | Key columns | Notes |
| --- | --- | --- |
| `users` | id, email, password\_hash, role, created\_at | Unique index on email. Role is `Seeker` or `HR`. |
| `refresh_tokens` | id, user\_id, token\_hash, expires\_at, revoked\_at | Only the hash is stored. |
| `seeker_profiles` | user\_id (PK), full\_name, title, seniority, years\_experience, city, work\_mode, about, default\_cv\_id | One row per Seeker. |
| `skills` | id, name, slug | Shared dictionary; unique slug. |
| `seeker_skills` | seeker\_id, skill\_id, level | Composite PK. Index on skill\_id. |
| `companies` | id, name, logo\_key, about, contact\_email | contact\_email receives CVs. |
| `hr_profiles` | user\_id (PK), company\_id, full\_name |  |
| `jobs` | id, company\_id, posted\_by, title, seniority, city, work\_mode, employment\_type, description, status, published\_at, closes\_at | Status: `Draft`, `Published`, `Closed`. Index on (status, published\_at). |
| `job_skills` | job\_id, skill\_id, is\_required, weight | Composite PK. Index on skill\_id. Weight 1 to 3. |
| `swipes` | id, seeker\_id, job\_id, direction, score, created\_at | Unique (seeker\_id, job\_id). Score saved at swipe time. |
| `applications` | id, seeker\_id, job\_id, cv\_id, score, status, email\_status, created\_at, decided\_at | Unique (seeker\_id, job\_id). Index on (job\_id, score DESC). |
| `cvs` | id, seeker\_id, kind, file\_key, file\_name, size\_bytes, created\_at, deleted\_at | Kind: `Generated` or `Uploaded`. Soft delete. |
| `notifications` | id, user\_id, type, payload, created\_at, read\_at | Index on (user\_id, read\_at). |
| `outbox_messages` | id, type, payload, created\_at, processed\_at | Filtered index on unprocessed rows. |
| `email_log` | id, application\_id, recipient, status, attempts, last\_error, sent\_at | Unique application\_id makes sending idempotent. |

Application status moves one way: `Sent` to `Viewed` to `Matched` or `Declined`. A match is an application with status `Matched`, so V1 needs no separate matches table.

## 5. Matching and feed

The match score is a number from 0 to 100, computed on demand for one Seeker against candidate jobs and never precomputed for every pair. With 8,000 Seekers and a few thousand jobs, a full score table would be millions of rows that go stale on every profile edit.

```
score = 60·S + 15·T + 15·L + 10·G
```

| Part | Weight | How it is computed |
| --- | --- | --- |
| S, skills | 60 | Sum of weights of the job's skills the Seeker has, divided by the sum of all the job's skill weights. Nice-to-have skills count at half weight. |
| T, title | 15 | 1 if the titles share a family (for example Backend Developer), 0.5 on partial word overlap, otherwise 0. |
| L, seniority | 15 | 1 for the same level, 0.5 for one level apart, otherwise 0. |
| G, location | 10 | 1 if the job is remote or in the Seeker's city, otherwise 0. |

**Building a feed**

1. Candidate query: published jobs that share at least one skill with the Seeker and that the Seeker has not swiped.
2. Score the candidates in application code and drop anything below 30.
3. Keep the top 200, ordered by score, then by published date.
4. Store them in a Redis sorted set for 30 minutes and serve pages of 10 from it.
5. Each swipe removes that job from the set. When the set runs low or expires, rebuild it.

The same score is saved on the swipe and the application, so HR's ranked applicant list is a plain indexed query. Keep the scoring in one class behind an interface, so the formula can change without touching the feed code.

## 6. Swipe, apply and email pipeline

The swipe request only writes to the database and returns; everything slow (email, notifications, PDF generation) happens in the worker through RabbitMQ. This answers the background service versus microservice question: a separate worker process in the same solution gives you real queue experience without the cost of a second codebase.

**Right-swipe, step by step**

1. Client sends `POST /swipes` with the job id, direction and optional CV id.
2. API increments the Seeker's daily counter in Redis. Over the limit of 50, it returns 429 and stops.
3. In one database transaction the API inserts the swipe, the application and an `ApplicationSubmitted` row in `outbox_messages`.
4. API removes the job from the cached feed and returns 201 with the remaining swipes.
5. The outbox publisher (a hosted service in the worker) reads unprocessed rows every 2 seconds, publishes them to RabbitMQ and marks them processed.
6. The email consumer loads the CV from object storage, sends it to the company's contact email and writes `email_log`.
7. The notification consumer creates an in-app notification for HR.

The outbox is what makes this safe: if RabbitMQ is down, the swipe still succeeds and the message is published later. Without it, a crash between the database commit and the publish would lose the email.

**RabbitMQ topology**

| Routing key | Queue | Consumer does |
| --- | --- | --- |
| `application.submitted` | `email.application` | Sends the CV email to the employer |
| `application.submitted` | `notify.inapp` | Notifies HR of a new applicant |
| `application.decided` | `notify.inapp` | Notifies the Seeker of a match or decline |
| `application.decided` | `email.match` | Emails the Seeker when matched |
| `profile.updated` | `cv.generate` | Regenerates the PDF CV |
| `profile.updated` | `feed.invalidate` | Deletes the Seeker's cached feed |

All queues bind to one topic exchange, `stackt.events`. A failed message is retried 3 times with a growing delay, then moved to a dead-letter queue you can inspect in the RabbitMQ management UI. Consumers must be idempotent, because a message can arrive twice: the email consumer checks `email_log` for the application id before sending.

## 7. Redis

Redis does four jobs here, and each one can be lost without losing data.

| Key | Type | TTL | Purpose |
| --- | --- | --- | --- |
| `feed:{seekerId}` | Sorted set, job id by score | 30 min | Cached ranked feed |
| `swipes:{seekerId}:{yyyyMMdd}` | Counter | 26 h | Daily swipe limit, incremented atomically with `INCR` |
| `job:{jobId}` | String, JSON job card | 10 min | Saves a database read per card |
| `skills:all` | String, JSON list | 24 h | Skill dictionary for autocomplete |
| `login:fail:{email}` | Counter | 15 min | Locks login after 5 failed attempts |
| `revoked:{jti}` | String | Remaining token life | Access tokens revoked at logout |

The date in the swipe key uses Asia/Baku time, so the limit resets at local midnight. Use the cache-aside pattern throughout: read Redis, on a miss read the database and write Redis.

## 8. CV handling

Every Seeker always has at least one CV to send, because a generated one is created when the profile is first completed.

- **Generated CV.** The worker builds a PDF from profile data whenever the profile changes and replaces the previous generated file.
- **Uploaded CV.** PDF or DOCX, up to 5 MB, at most 5 per Seeker. The API checks the file signature, not only the extension.
- **Choosing.** One CV is the default. A swipe uses the default unless the request names another CV id.
- **Storage.** Files live in S3-compatible object storage (MinIO in Docker). The database stores only the file key. Downloads use presigned URLs valid for 5 minutes.
- **Deleting.** Delete hides the CV from the Seeker at once (`deleted_at`). A nightly job removes the file once no open application points to it, so HR links to already-sent CVs do not break.

Applications reference the CV by id and do not copy the file. Copying a 300 KB file per application would add about 3.6 GB a day at the load in section 12.

## 9. API design

One REST API under `/api/v1` serves both clients. Every endpoint except register, login and refresh needs a JWT bearer token, and the role column says who may call it.

| Method and path | Role | Purpose |
| --- | --- | --- |
| `POST /auth/register` | Public | Create account with role |
| `POST /auth/login` | Public | Returns access and refresh tokens |
| `POST /auth/refresh` | Public | Rotates the refresh token |
| `POST /auth/logout` | Any | Revokes tokens |
| `GET /me` | Any | Current user and role |
| `GET /skills?q=` | Any | Skill autocomplete |
| `GET /notifications` | Any | Paged notifications |
| `POST /notifications/{id}/read` | Any | Mark as read |
| `GET /seeker/profile` | Seeker | Read own profile |
| `PUT /seeker/profile` | Seeker | Update profile and skills |
| `GET /seeker/cvs` | Seeker | List CVs |
| `POST /seeker/cvs` | Seeker | Upload a CV (multipart) |
| `POST /seeker/cvs/generate` | Seeker | Regenerate the CV from the profile |
| `PUT /seeker/cvs/{id}/default` | Seeker | Set default CV |
| `GET /seeker/cvs/{id}/download` | Seeker | Presigned download URL |
| `DELETE /seeker/cvs/{id}` | Seeker | Delete a CV |
| `GET /feed?cursor=&limit=10` | Seeker | Next job cards with score |
| `GET /jobs/{id}` | Seeker | Job detail with score breakdown |
| `POST /swipes` | Seeker | Swipe left or right |
| `GET /swipes/quota` | Seeker | Swipes used and remaining today |
| `GET /applications?status=` | Seeker | Applied list |
| `GET /applications/{id}` | Seeker | One application and its status |
| `GET /hr/company` | HR | Read company |
| `PUT /hr/company` | HR | Update company |
| `GET /hr/jobs` | HR | Own jobs with applicant counts |
| `POST /hr/jobs` | HR | Create a draft job |
| `PUT /hr/jobs/{id}` | HR | Edit a job |
| `POST /hr/jobs/{id}/publish` | HR | Publish |
| `POST /hr/jobs/{id}/close` | HR | Close |
| `GET /hr/jobs/{id}/applicants?status=` | HR | Applicants ranked by score |
| `GET /hr/applications/{id}` | HR | Applicant detail, marks it Viewed |
| `GET /hr/applications/{id}/cv` | HR | Presigned URL for the sent CV |
| `POST /hr/applications/{id}/decision` | HR | Shortlist or pass |

**Conventions**

- Errors use the RFC 7807 `ProblemDetails` shape that ASP.NET Core produces.
- Lists use cursor pagination and return `items` and `nextCursor`.
- A duplicate swipe returns 409. The daily limit returns 429. Every swipe response carries `remainingSwipes`.
- HR endpoints check ownership: the job must belong to the caller's company, otherwise 404.

## 10. Auth and security

Access is a short-lived JWT plus a rotating refresh token.

- Access token lives 15 minutes and carries user id, role and a `jti`. Refresh token lives 14 days, is stored hashed and is replaced on every use.
- Passwords are hashed with ASP.NET Core Identity's password hasher.
- Authorization uses two policies, `SeekerOnly` and `HrOnly`, plus per-resource ownership checks.
- Login is locked for 15 minutes after 5 failed attempts. The built-in ASP.NET Core rate limiter caps requests per user.
- CV files are never public. Object storage is reachable only from the API and worker; clients get short presigned URLs.
- Secrets come from environment variables in compose, never from the repository.

## 11. Docker and deployment

One `docker compose up` starts the whole system on your laptop, and the same file is the base for a single small server.

| Service | Purpose | Exposed port |
| --- | --- | --- |
| `api` | ASP.NET Core Web API | 8080 |
| `worker` | Outbox publisher and RabbitMQ consumers | none |
| `db` | PostgreSQL | 5432 |
| `redis` | Cache and counters | 6379 |
| `rabbitmq` | Message broker with management UI | 5672, 15672 |
| `minio` | S3-compatible storage for CVs | 9000, 9001 |
| `mailpit` | Catches outgoing email in development | 1025, 8025 |
| `web` | Angular app behind nginx, added in the web phase | 80 |

The API and worker each get a multi-stage Dockerfile: build with the SDK image, run on the smaller ASP.NET runtime image. Add health checks for `db`, `redis` and `rabbitmq`, and make `api` and `worker` wait for them with `depends_on`. Database migrations run from a one-off command, not on API startup.

## 12. Capacity at 10,000 users

Peak load is about 3 swipes per second, which one API instance, one worker and one database handle with a wide margin. Redis and RabbitMQ are here for clean design and for learning, not because the load demands them.

| Measure | Estimate | Assumption |
| --- | --- | --- |
| Seekers | 8,000 | 80% of registered users |
| Daily active Seekers | 1,600 | 20% of Seekers |
| Swipes per day | 48,000 | 30 per active Seeker |
| Applications and emails per day | 12,000 | 25% of swipes go right |
| Peak swipes | 2.7 per second | 20% of the day's swipes in one hour |
| Peak emails | 0.7 per second | Same peak hour |
| Swipe rows per year | 17.5 million | 48,000 a day |
| CV storage | 4.8 GB | 2 files of 300 KB per Seeker |

All figures are estimates built from the stated assumptions, not measurements. The first thing to outgrow is email: 12,000 messages a day is above the free tier of most email providers.

## 13. Build phases

Backend first in full, then Flutter, then Angular. Each phase ends with something you can run and test.

1. **Foundation.** Solution structure, Dockerfiles, compose with `db`, EF Core migrations, register, login, refresh.
2. **Profiles and jobs.** Seeker profile, skills dictionary, company, job CRUD and publish.
3. **Matching and feed.** Score class with unit tests, candidate query, feed endpoint, then add Redis caching and measure the difference.
4. **Swipes and applications.** Swipe endpoint, Redis daily limit, application rows, outbox table.
5. **Messaging.** RabbitMQ in compose, worker project, outbox publisher, email consumer with Mailpit, retries and dead-letter queue.
6. **CVs.** MinIO, upload, PDF generation consumer, default CV, delete and nightly cleanup.
7. **HR side.** Ranked applicants, decisions, matches, notifications.
8. **Hardening.** Integration tests, structured logging, rate limiting, health checks.
9. **Flutter app.** Seeker flow first, then HR.
10. **Angular web.** HR dashboard first, since HR works at a desk, then the Seeker pages.

Stretch goals after V1: AI-tailored CV per job, push notifications, in-app chat after a match.

## 14. Open decisions

These six are left for you to decide; each has a default the rest of the document assumes.

- [ ] **Database engine.** Default PostgreSQL, because its container is light. SQL Server is the alternative if you prefer the engine you use at work; nothing else in the design changes.
- [ ] **Does a left-swipe count against the daily limit?** Default yes, all 50 swipes count. Counting only right-swipes protects employers from spam but lets users skip forever.
- [ ] **Can a Seeker undo a swipe?** Default no. An undo after a right-swipe cannot recall the email.
- [ ] **Where does the CV email go?** Default the company's contact email. The alternative is the HR user who posted the job.
- [ ] **CV retention after delete.** Default: the file stays until every application using it is closed. Stricter privacy would remove it at once and show HR a placeholder.
- [ ] **Can HR discover Seekers who have not applied?** Default no in V1. Adding it makes the product fully two-sided but needs a second feed and consent from Seekers.
