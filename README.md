# PULSE — Gym operating system

PULSE is a tenant-scoped gym management SaaS foundation built with Next.js App Router, TypeScript, Tailwind CSS, PostgreSQL, and Drizzle ORM. This repository currently implements a **working operational vertical slice**, not the full long-term feature list.

## Current implementation

- Public landing page with pricing, gym registration, login and logout.
- Signed, HTTP-only, same-site session cookies; bcrypt password hashes; login/registration rate limiting; server-side route protection.
- Gym onboarding in a transaction: gym, owner, 14-day trial, starter membership plans, and welcome notification.
- Tenant-scoped dashboard computed from database records: member counts, active/expiring memberships, check-ins, six-month revenue trend, recent members and notices.
- Member registration, search, CSV export, detail, status/contact editing, QR generation, and renewal.
- Membership plan creation; manual gym payment recording and transaction list; attendance by QR token with membership validation and same-day duplicate prevention.
- Analytics, notifications, workspace settings, audit entries for key writes, responsive UI.

**Not yet implemented:** FastAPI service, Alembic migrations, granular configurable staff permissions, staff invitations, trainer/workout modules, separate member portal, password reset/email verification, refresh tokens, cloud uploads, provider-backed email/WhatsApp, Razorpay subscriptions/webhooks, receipts as dedicated PDFs, and production subscription enforcement. Pricing cards are indicative; billing is not enabled. Payment recording is a manual ledger, not online payment processing. Do not use this phase as a complete production payment or access-control system.

## Architecture and data decisions

The supplied platform runtime is Next.js + Drizzle/PostgreSQL, so the first runnable slice uses Next route handlers for its API. A future FastAPI service can replace those route handlers behind the same frontend API boundary; Alembic would then own schema migrations. Do not run Drizzle and Alembic as simultaneous schema authorities.

```
Browser → Next.js (UI + route handlers) → Auth/session + tenant scope → PostgreSQL
                         ↘ future FastAPI and provider integrations
```

`gyms` own `users`, `members`, `membership_plans`, `member_memberships`, `payments`, `attendance_records`, `notifications`, and `gym_subscriptions`. `members` have membership history, payments and attendance. `subscription_plans` and `gym_subscriptions` represent **platform billing**, completely separate from `membership_plans` and `payments` (gym revenue). UUID primary keys, foreign keys, unique constraints, and tenant/date indexes protect relational integrity. Audit logs record sensitive operational writes.

Tenant context comes only from a verified cookie and the current database user row, never from a client-provided gym ID. Protected reads and mutations include `gymId` conditions; referenced member/plan IDs are checked against that same gym before writes. An inactive gym cannot authenticate into a workspace. Current operational roles are owner, manager and staff; finer-grained policies and the trainer/member/super-admin experiences are future phases.

## Run locally

Prerequisites: Node.js 20+, npm, PostgreSQL 15+.

1. Copy `.env.example` to `.env` and set a real `DATABASE_URL` and a random `AUTH_SECRET` (at least 32 characters). On macOS/Linux: `cp .env.example .env && openssl rand -hex 32`. On Windows PowerShell: `Copy-Item .env.example .env`; generate a cryptographically random secret and update `.env`.
2. Create the PostgreSQL database named in `DATABASE_URL`.
3. `npm install`
4. `npx drizzle-kit push` (current development schema sync; versioned migrations should be added before production rollout).
5. `npm run dev` and visit `http://localhost:3000`.
6. Select **Start your free trial** to create a gym and owner account. No preconfigured production credentials exist.

For a production build, run `npx next typegen`, `npm exec tsc -- --noEmit`, then `npm run build`. Set `AUTH_SECRET` and `DATABASE_URL` in your deployment environment. Use HTTPS, a managed PostgreSQL instance, proper backups, and a migration process before accepting real customer data.

## API map

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/workspace/overview|members|member?id=...|plans|payments|attendance`
- `POST /api/workspace/members|plans|payments|attendance|renew`
- `PATCH /api/workspace/members|settings`
- `GET /api/health`

All `/api/workspace/*` routes require an authenticated gym user; mutations require owner, manager, or staff as appropriate. Error responses contain an `error` message with an HTTP status.

## Roadmap

1. **Architecture / setup:** tenant model, responsive design system, schema, working Next/PostgreSQL runtime. **Done.**
2. **Authentication / foundation:** registration, login, signed cookie, role gates, trial onboarding. **Basic slice done; password recovery, verification, refresh, invitations and platform administration outstanding.**
3. **Gym operations:** dashboard, members, memberships, payments, QR attendance. **Basic slice done; advanced billing, reporting and dedicated PDF receipts outstanding.**
4. **Advanced:** trainers, workouts, member portal, outbound notifications, advanced analytics. **Outstanding.**
5. **SaaS business:** configurable plans, subscription enforcement, Razorpay server verification/webhooks and invoices. **Outstanding.**
6. **Quality / deployment:** granular RBAC, durable rate limiting, audit expansion, automated frontend/backend/e2e tests, Docker, FastAPI/Alembic extraction, observability and operations hardening. **Outstanding.**

## Smoke test

With the server running, execute `node tests/smoke.mjs`. It creates two temporary gym workspaces, registers a member, records payment, checks in, rejects a duplicate check-in, and asserts cross-tenant access is denied. These are development test accounts, not production credentials.
