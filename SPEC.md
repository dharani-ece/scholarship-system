# SPEC: Scholarship Management and Mailing System on Next.js + Vercel

Status: draft for review. Checked against Vercel's docs on 2026-12-20: private Blob stores, client uploads with size and type limits, `maxDuration` and cron configuration. **Not confirmed:** the 4.5 MB request-body limit, Hobby-plan cron frequency, and default function run times (the design avoids depending on them; check the limits page before M6). Replaces the Python/Streamlit front end and the FastAPI back end with one Next.js (TypeScript) project deployed on Vercel. Requirements stay as in `Scholarship_System_Requirements_v2.docx`; build order stays as in `PLAN.md`.

## 1. Where the project stands

| Part | State |
|---|---|
| Python phases 1-4 (foundation, login and roles, scholarships and profile, eligibility) | Built, 61 pytest tests pass |
| Phases 5-9 (applications, mailing, reports, AI, polish) | Not started. Build them directly in Next.js, not in Python |
| This spec | Port phases 1-4 to Next.js, then continue with 5-9 on the new stack |

The Python code in `backend/` is the reference for behaviour and is not deployed. Delete it only after the Next.js version passes the ported tests (section 15).

## 2. Decisions

| Topic | Choice |
|---|---|
| Framework | Next.js, App Router, TypeScript (use the latest stable release at scaffold time, then pin it) |
| Back end | Next.js route handlers (`app/api/**`) and server actions. No separate server |
| Database | Neon Postgres, added from the Vercel Marketplace |
| ORM and migrations | Drizzle ORM + drizzle-kit, using the Neon serverless driver |
| Validation | zod, one schema per API input, shared by form and server |
| UI | Tailwind CSS + shadcn/ui, React Hook Form |
| Auth | Own email and password login. bcryptjs for hashes, `jose` for a signed JWT kept in an httpOnly cookie |
| Email | Resend |
| File storage | Vercel Blob (see 4 for the privacy rule) |
| Scheduled jobs | Vercel Cron |
| AI | `@anthropic-ai/sdk`, Claude Sonnet 5.5 (`claude-sonnet-5-5`) for documents, Claude Haiku 5.5 (`claude-haiku-5-5`) for emails and chat |
| Reports | `exceljs` for Excel, `pdf-lib` or `@react-pdf/renderer` for PDF |
| Tests | Vitest for rules and API, Playwright for a few end-to-end flows |
| Hosting | Vercel, one project, deployed from GitHub |

## 3. Architecture

```
Browser (React, Tailwind)
   |  HTTPS, httpOnly session cookie
   v
Vercel: Next.js app
   |- pages and server components  (role-based screens)
   |- app/api/**                   (route handlers, zod-validated)
   |- app/api/cron/**              (called by Vercel Cron with CRON_SECRET)
   |- lib/eligibility.ts           (pure rules, no database)
   |
   |--> Neon Postgres     (all data, email queue, login throttle)
   |--> Vercel Blob       (uploaded documents)
   |--> Resend            (email)
   '--> Anthropic API     (AI features, Phase 8)
```

## 4. Vercel limits that shape the design

| Limit | What it breaks today | What the spec does |
|---|---|---|
| Functions have no writable, persistent disk | SQLite file, `uploads/` folder | Postgres on Neon, files in Vercel Blob |
| Request bodies to a function are capped at about 4.5 MB | 5 MB document uploads | The browser uploads straight to Blob using a short-lived token from our API. The token sets the 5 MB and PDF/JPG limits |
| No always-on process | APScheduler reminders, retry loop | Vercel Cron routes plus an email queue table (section 10) |
| Functions have a maximum run time | Sending 1,000 bulk emails in one request | Queue rows, send in batches of 50 per invocation, continue from the cron route |
| Servers run in UTC | "Is the deadline today?" would be off by 5.5 hours | All "today" checks use `APP_TIMEZONE` (default `Asia/Kolkata`) |
| Cron frequency depends on the plan (Hobby is limited, often once a day) | 15-minute email retries | Design for one run a day. Check current plan limits before launch |
| Streamlit needs a long-running Python server | The whole front end | Replaced by Next.js pages |

**Document privacy rule.** Income certificates and marksheets must not be reachable by guessing a URL. Vercel Blob supports private stores (confirmed in its docs), so create the store with `--access private` and upload with `access: 'private'`. Serve files only through `GET /api/documents/[id]`, which reads the file with `get(..., { access: 'private' })` after checking the caller's role and ownership **inside the route handler** (not in middleware) and sends `Cache-Control: private, no-cache`.

**Upload flow.** (1) The browser asks `POST /api/documents/upload-token`; the server checks the student owns the application, then returns a client token limited to PDF and JPG and a 5 MB maximum (`allowedContentTypes`, `maximumSizeInBytes`). (2) The browser uploads straight to Blob. (3) The browser then calls `POST /api/documents` with the returned pathname, and the server verifies the blob exists and records the row. Do not rely on the Blob `onUploadCompleted` webhook to create the row: it cannot reach `localhost`, so it would work only after deploying.

## 5. Repository layout

```
/
  SPEC.md  PLAN.md  README.md  .env.example  vercel.json
  drizzle.config.ts  vitest.config.ts  playwright.config.ts
  drizzle/                     generated SQL migrations (committed)
  src/
    app/
      (public)/login, register, forgot-password, reset-password
      (student)/dashboard, profile, applications, outside
      (staff)/review, scholarships, students, mailing, reports
      (admin)/users
      api/                     route handlers, grouped as in section 8
    db/  schema.ts  client.ts  seed.ts
    lib/ auth.ts  roles.ts  eligibility.ts  scholarships.ts  email.ts
         storage.ts  ai.ts  time.ts  validation/*.ts  rate-limit.ts
    components/ ui/ (shadcn)  scholarship-card.tsx  rules-text.ts ...
    proxy.ts                   redirects by login state and role (called middleware.ts before Next.js 16)
  tests/  unit/  api/  e2e/
  legacy-python/               old backend, tests and Streamlit pages kept for reference
```

## 6. Data model (Postgres)

Same ten tables as the Python version. Changes: real timestamps with time zone, enums for fixed values, money as `numeric(12,2)`, and the unique and foreign-key constraints SQLite never enforced.

| Table | Columns (type) | Constraints |
|---|---|---|
| `users` | id serial, name, email, phone, password_hash, role enum(student, officer, admin), is_active bool, created_at | email unique, stored lowercase |
| `students` | id, user_id, roll_no, department, year int, marks_percent numeric(5,2), family_income numeric(12,2), category enum, gender enum, dob date null, address | user_id unique, FK to users |
| `scholarships` | id, name, category enum(college_approved, outside), provider, provider_type enum(college, government, private, trust), description, amount, seats, budget, deadline date null, min_marks, max_income, allowed_departments text[], allowed_years int[], allowed_categories text[], allowed_gender enum or null, official_link, status enum(open, closed), created_at | arrays replace the comma-separated strings |
| `applications` | id, ref_no, student_id, scholarship_id, status enum, provider_ref_no, award_amount, score, remarks, submitted_at, updated_at | unique (student_id, scholarship_id); ref_no unique, format `SCH-YYYY-00045` |
| `documents` | id, application_id, doc_type, blob_url or pathname, size, content_type, verified, remarks, ai_remarks, uploaded_at | FK to applications |
| `disbursements` | id, application_id, amount, paid_on, transaction_ref | FK |
| `email_templates` | id, event unique, subject, body | |
| `email_log` | id, recipient, template_id, subject, campaign, status enum(queued, sending, sent, failed), attempts, error, scheduled_for, sent_at, created_at | index on (status, scheduled_for) |
| `eligible_matches` | id, student_id, scholarship_id, match_score, reason, notified | **unique (student_id, scholarship_id)** |
| `college_letter_requests` | id, student_id, scholarship_id, purpose, status, created_at | |
| `login_attempts` | id, key (email + ip), at | for throttling (section 7) |

Application status values. College: `draft, submitted, verified, approved, rejected, disbursed`. Outside: `applied, awarded, not_awarded, verified`.

## 7. Auth and roles

- `POST /api/auth/login` checks the password, then sets a cookie `session` (httpOnly, Secure, SameSite=Lax, 8 hours). The JWT holds the user id only. Every request re-reads the user, so a disabled account is locked out at once (same behaviour as the Python tests).
- A password-reset token is a separate JWT with `purpose: "reset"`, 30 minutes, tied to the last 8 characters of the current password hash so it works once. A reset token is never accepted as a session.
- Registration always creates a `student`. The role is never read from the request body.
- Forgot-password gives the same answer whether or not the email exists. The reset link is now **emailed** (it was printed to the console in Python).
- Throttle login and forgot-password: 5 attempts per 15 minutes per email + IP, counted in `login_attempts`.
- State-changing routes accept JSON only and check the `Origin` header against the site URL.
- `proxy.ts` (the Next.js 16 name for middleware; the installed version's bundled docs confirm the rename) redirects signed-out users to `/login` and sends each role to its own area. The real check is always repeated in the route handler through `requireRole(...)`.
- Admins cannot disable their own account.

## 8. API surface

All routes live under `/api`, return JSON, and validate input with zod. Errors use `{ "error": "message" }` with the same status codes the Python tests expect (401, 403, 404, 409, 422, 400).

| Route | Methods | Who | Notes |
|---|---|---|---|
| `/auth/register` | POST | public | Email lowercased, password 8+ characters |
| `/auth/login`, `/auth/logout` | POST | public / signed in | Cookie session |
| `/auth/me` | GET | signed in | |
| `/auth/forgot-password`, `/auth/reset-password` | POST | public | Emailed link |
| `/auth/change-password` | POST | signed in | |
| `/users`, `/users/[id]/active` | GET, POST, PATCH | admin | Staff creation allows officer and admin only |
| `/meta` | GET | public | Departments, categories, genders, provider types |
| `/scholarships` | GET, POST | signed in / admin, officer | Students see open ones only, never the budget. Officers create outside scholarships only |
| `/scholarships/[id]` | GET, PUT | signed in / admin, officer | Category cannot change |
| `/scholarships/[id]/status` | PATCH | admin, officer | open or closed |
| `/students/me` | GET, PUT | student | Saving refreshes matches |
| `/students` | GET | officer, admin | Search by `q`, `department`, `year` |
| `/eligible/me` | GET | student | Matches, plus failed-rule reasons for the rest |
| `/eligible/scholarship/[id]` | GET | officer, admin | Eligible students, best fit first |
| `/eligible/refresh` | POST | admin | Recompute everything |
| `/applications` ... | | | Phase 5, see section 12 |
| `/documents/upload-token`, `/documents/[id]` | POST, GET | student, staff | Phase 5, see section 4 |
| `/mailing/*` | | officer, admin | Phase 6 |
| `/reports/*` | GET | admin, sponsor-free | Phase 7 |
| `/ai/*` | POST | per feature | Phase 8 |
| `/cron/daily` | GET | Vercel Cron only | Checks `Authorization: Bearer CRON_SECRET` |

## 9. Business rules to carry over exactly

These are verified today by the Python tests. Port them into `lib/eligibility.ts` and `lib/validation/*.ts`, with the same tests.

**Eligibility** (`check(student, scholarship)`). A scholarship is open when status is `open` and the deadline is empty or today or later (in `APP_TIMEZONE`). A student can be matched only with a complete profile: department, gender, category, year, marks above 0 and family income above 0. Rules, each skipped when empty or 0:

| Rule | Passes when |
|---|---|
| Minimum marks | student marks >= min (equal passes) |
| Maximum income | student income <= max (equal passes) |
| Departments | student department is in the list |
| Years | student year is in the list |
| Categories | student category is in the list |
| Gender | student gender equals the required gender |

All set rules must pass. Every failed rule is reported as a sentence, for example "Marks 79% are below the required 80%". Fit score = `min(100, 60 + 8 * number of rules set)`. Ranking: score high to low, then amount high to low, then deadline soonest. "Not eligible" list: fewest failed rules first, then soonest deadline.

**Match syncing.** Recompute after: a student saves their profile, a scholarship is created, edited, closed or re-opened, an admin presses recalculate, and in the daily cron. Keep `notified` on rows that stay matched, delete rows that no longer match, never create duplicates (now enforced by the unique constraint).

**Scholarship input.** Name 3-150 characters. Amount, seats, budget and income at 0 or more. Marks 0-100. Years 1-6. Departments and categories must come from the allowed lists. Official link, if given, must start with `http://` or `https://`. A new scholarship cannot have a past deadline. College scholarships force provider type `college`. Outside scholarships need a provider name, a non-college provider type and an official link, and seats and budget are forced to 0. Officers cannot create or edit college scholarships.

**Student profile.** Year 1-6, marks 0-100, income 0 or more, department and category from the lists, gender Male, Female or Other, date of birth in the past.

## 10. Email (Resend)

- `lib/email.ts` renders a stored template (`{{ student_name }}` style placeholders, same six templates as the seed) and **inserts a row in `email_log` with status `queued`**. A sender function then takes queued rows in batches of 50, sends through Resend, and marks them `sent` or `failed` with the error. This keeps the request fast and makes bulk mail survive the run-time limit.
- Triggers: welcome on registration, application submitted, status changed, award approved, deadline reminder (7 days and 1 day), new match (rows in `eligible_matches` with `notified = false`), password reset.
- Retries: a failed row is retried up to 3 times by the daily cron, then stays `failed` and shows in the admin email log.
- Bulk mail: officer picks filters (scholarship, status, department, year), sees the recipient count and a preview, then sends now or schedules a time. Rows with `scheduled_for` in the future wait for the cron or a manual "send due mail" button.
- Resend only delivers to your own address until you verify a sending domain. Until then set `EMAIL_DEV_REDIRECT=you@example.com` so every email goes to one test inbox, with the real recipient written in the subject line. Never leave this unset in a demo that uses fake student addresses.
- Optional-mail opt-out: students can untick optional campaigns on their profile. Mandatory mail (status, awards, password reset) always sends.

## 11. Scheduled jobs (`vercel.json`)

```json
{ "crons": [ { "path": "/api/cron/daily", "schedule": "30 2 * * *" } ] }
```

Cron times are UTC. Vercel's docs also describe a newer `schedules` setting that replaces `crons` and uses queue topics. Both were documented when this spec was written; use whichever the current docs recommend at milestone M6, because the job itself does not change. Set the route's `export const maxDuration` explicitly and read it in the batch loop instead of hard-coding a time.

The daily job (08:00 IST = 02:30 UTC) does four things in order: refresh all matches, queue deadline reminders (7 days and 1 day ahead, once per student and scholarship), queue "new match" emails for unnotified matches, then send queued and retry-eligible emails in batches until about 80% of the run-time limit is used. Every step is safe to run twice.

## 12. Phases still to build (new work, on the new stack)

- **Applications (Phase 5).** Apply (blocked if not eligible, deadline passed, profile incomplete or already applied), drafts, document upload via Blob token, officer verify or reject each document with a comment, shortlist, admin approve or reject with budget check (approval cannot exceed the remaining budget), disbursement record, status history. Outside tracker: record application and provider reference, update result, upload award letter, officer verifies it. College letter requests.
- **Mailing (Phase 6).** Section 10.
- **Reports (Phase 7).** Counts, amounts and success rate by category and by scholarship; Excel and PDF export from route handlers.
- **AI (Phase 8).** Document check (Sonnet 5.5, vision) that extracts marks or income from an uploaded marksheet or certificate and flags a mismatch with the profile; email draft writer and student chatbot (Haiku 5.5, answers only from scholarship data); outside notice reader that fills the scholarship form for the admin to confirm. The AI only suggests; an officer makes every decision. Warn students that uploaded documents are sent to the AI service.

## 13. Pages

| Area | Pages |
|---|---|
| Public | Login, Register, Forgot password, Reset password |
| Student | Dashboard (tabs: College approved, Eligible for me, Outside), Profile, My applications, Outside tracker, AI chat |
| Officer | Review queue, Outside scholarships, Students, Mailing |
| Admin | Everything an officer has, plus Scholarship setup (both kinds), Approvals, Users, Reports, Email log |

Screens mirror the Streamlit pages built so far. Use server components for lists and client components only for forms and filters. Forms show field-level errors from the zod messages. Toast messages after saves (Streamlit lost plain messages on refresh, so keep toasts).

## 14. Environment variables

| Name | Used for | Where it comes from |
|---|---|---|
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Neon | Added automatically by the Neon integration |
| `AUTH_SECRET` | Signing session and reset tokens (32+ random bytes) | You generate it |
| `APP_URL` | Reset links and Origin check | Your Vercel domain |
| `APP_TIMEZONE` | "Today" in eligibility | `Asia/Kolkata` |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sending mail | Resend dashboard |
| `EMAIL_DEV_REDIRECT` | Test inbox for all mail | You, until a domain is verified |
| `BLOB_READ_WRITE_TOKEN` | Uploads | Added by the Blob store |
| `ANTHROPIC_API_KEY` | AI features | Anthropic console |
| `CRON_SECRET` | Protects `/api/cron/*` | You generate it |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin account on a fresh production database | You, then remove |

Secrets go only in Vercel's environment settings and a local `.env.local`, which is git-ignored. `.env.example` lists the names with empty values.

## 15. Testing and acceptance

The 61 Python tests are the acceptance suite. Port them one for one to Vitest (rules as unit tests, routes as API tests against a test Neon branch or a local Postgres), then add the new Phase 5-8 tests. Done means:

1. Every ported test passes, including the rule boundaries (marks of exactly the minimum qualify, income of exactly the maximum qualifies, closed or past-deadline scholarships never match).
2. Role checks: a student cannot reach any staff or admin route, an officer cannot create a college scholarship, a disabled user's existing cookie stops working at once.
3. A reset token cannot be used as a session and works once.
4. Playwright smoke tests pass on a preview deployment: student registers, completes profile, sees matches, applies, officer verifies, admin approves, and the email appears in the log.
5. A 5 MB PDF uploads, a 6 MB one is refused, and another student cannot download it.
6. The daily cron route returns 401 without `CRON_SECRET` and sends queued mail with it.
7. `npm run build` and `npm run lint` are clean with strict TypeScript.

## 16. Deployment steps

1. Push the project to a GitHub repository (private). `.gitignore` covers `.env*`, `.vercel`, `node_modules`.
2. In Vercel: Add New, Project, import the repository. Framework preset is Next.js.
3. Storage tab: add **Neon** (Marketplace) and a **Blob** store. Vercel fills in `DATABASE_URL` and `BLOB_READ_WRITE_TOKEN`.
4. Settings, Environment Variables: add the rest of section 14 for Production and Preview. Use a separate Neon branch for Previews so test data never touches production.
5. Run migrations: `npx drizzle-kit migrate` against the production URL (from your laptop with the pulled env, or a build step). Create the first admin with `ADMIN_EMAIL` and `ADMIN_PASSWORD`. **Do not load the demo seed (`demo1234` accounts) into production.** The seed script refuses to run when `VERCEL_ENV=production` unless `SEED_DEMO=true`.
6. Resend: verify a sending domain, set `EMAIL_FROM`, then unset `EMAIL_DEV_REDIRECT`.
7. Deploy. Check `/api/auth/me` returns 401 when signed out, log in as the admin, and run the Playwright smoke test against the production URL.
8. Confirm the cron job appears in Project, Settings, Cron Jobs and run it once by hand.
9. Add a custom domain if wanted, and turn on Vercel's bot and rate protection for `/api/auth/*`.

## 17. Build order

| Milestone | Work | Replaces |
|---|---|---|
| M0 | Scaffold Next.js, Tailwind, shadcn, Drizzle, Vitest. First deploy of an empty app with the Neon link | New |
| M1 | Schema, migrations, seed script, `/api/meta`, health route | Python phase 1 |
| M2 | Auth: register, login, logout, me, reset, change password, throttle, middleware, user admin | Phase 2 |
| M3 | Scholarships and student profile, cards, setup forms, staff student search | Phase 3 |
| M4 | `lib/eligibility.ts`, match syncing, Eligible tab, staff eligible list | Phase 4 |
| M5 | Applications, document upload and review, approvals, outside tracker | Phase 5 |
| M6 | Email queue, Resend, templates, bulk mail, daily cron | Phase 6 |
| M7 | Reports and exports | Phase 7 |
| M8 | AI features | Phase 8 |
| M9 | Polish, accessibility pass, README, demo script, production launch | Phase 9 |

Each milestone ends deployed to a preview URL for review, with its tests passing.

## 18. Open items

- Confirm your Vercel plan (Hobby or Pro) before M6. Cron frequency and the default function run time depend on it, and a docs search on 2026-12-20 did not return those numbers, so check the pricing and limits pages. The spec assumes one cron run a day.
- Optional: Vercel's firewall rate-limit SDK (`@vercel/firewall`) could replace the `login_attempts` table. It needs a rule set up in the dashboard, so the spec keeps the Postgres table, which works in local development too.
- Choose the sending domain for Resend, or keep `EMAIL_DEV_REDIRECT` for a college demo.
- Decide whether data from the SQLite demo needs moving. Assumed no: demo data is recreated by the seed, and there is no real data yet.
- Sponsor role from the original requirements is still out of scope, as in the Python build.
