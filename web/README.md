# Scholarship portal (Next.js + Vercel) — built from SPEC.md

Next.js 16 (App Router, TypeScript), Drizzle + Neon Postgres, zod, jose/bcryptjs auth, Resend email queue, Vercel Cron.
The Python agent in the repo root follows `plan.md`; this app follows `SPEC.md`.

## Built (milestones M0-M4, plus parts of M5 and M6)
- Schema and generated migration (`drizzle/`), all spec tables and enums.
- Auth: register (role never read from body), login, logout, me, forgot/reset (single-use, 30 min), change password, 5-per-15-min throttle, disabled users locked out at once, Origin check, `proxy.ts` redirects.
- Users admin, scholarships (create/edit/status with the spec's business rules), student profile, staff student search.
- `lib/eligibility.ts`: pure rules, IST "today", scoring and ranking; match syncing that keeps `notified`.
- Eligible endpoints, basic apply (blocked if ineligible / closed / incomplete / duplicate).
- Email queue, Resend sender (batches of 50, 3 retries, `EMAIL_DEV_REDIRECT`), daily cron guarded by `CRON_SECRET`.
- Simple pages: login, register, dashboard (3 tabs), profile, staff scholarship list.

## Not built yet
Document upload with Blob and review, approvals with budget check, disbursements, outside tracker, bulk mailing UI, reports (Excel/PDF), AI features (M7-M8), shadcn/ui styling, Playwright tests, status history.

## Run
With no `DATABASE_URL` set, local development uses an embedded Postgres (PGlite, stored in `web/.data`) that migrates and seeds itself on first request, including demo staff accounts `admin@demo.test` and `officer@demo.test` (password in `src/db/client.ts`). It is never used on Vercel. Set `DATABASE_URL` to use Neon.
```powershell
cd web
copy .env.example .env.local   # fill DATABASE_URL, AUTH_SECRET (32+ chars), CRON_SECRET, APP_URL
npm install --legacy-peer-deps
npx drizzle-kit migrate
npm run seed                    # templates; set ADMIN_EMAIL/ADMIN_PASSWORD for a first admin; SEED_DEMO=true for demo staff
npm run dev
npm test; npm run typecheck; npm run build
```

## Verified vs not
Verified: 32 Vitest tests (rules, validation, tokens), typecheck, lint (0 errors), production build, and unauthenticated route behaviour (401s, role injection rejected).
Not verified: anything touching a real database, Resend or Blob. No Neon database was available, so API routes were never run against Postgres.
