# Staging Readiness and Safe E2E Runbook

## Scope and safety boundary

This runbook prepares a Staging verification. It does not authorize a deployment, secret update, D1 migration, data import, or Production change.

- Target API Worker: `kp-exam-api-staging`
- Target D1 database: `kp_exam_platform_staging`
- Staging API origin: `https://kp-exam-api-staging.kridtayod.workers.dev`
- Staging Frontend origin: `https://kp-exam-platform-staging.kridtayod.workers.dev`
- Production resources are out of scope.

Before any Staging write or deployment, obtain a separate explicit approval that names the exact operation, target, and migration/deployment scope.

## Current blocker recorded from GitHub Actions

The Staging deployment workflow run inspected during this work stopped at the required Worker-secret check. Its log identified the following missing secret names:

- `GOOGLE_CLIENT_SECRET`
- `SESSION_SECRET`

No secret values are included here. The failure occurred before JavaScript validation, API Worker deployment, D1 health verification, Frontend deployment, or live integration checks.

An authorized operator must verify/configure these values in the Staging Worker secret store through the approved Cloudflare process. Do not put secret values in Git, GitHub Actions output, issue comments, PR descriptions, or this runbook.

The repository connector cannot read or change Cloudflare Worker secret values. This runbook therefore records the blocker; it does not claim the secrets have been configured.

## Pre-deployment checks (read-only)

- [ ] Confirm the selected Git branch and commit.
- [ ] Confirm the Staging Worker name is `kp-exam-api-staging`.
- [ ] Confirm the D1 binding is `DB`.
- [ ] Confirm the D1 database name is `kp_exam_platform_staging`.
- [ ] Confirm the Staging database ID is not the Production database ID.
- [ ] Confirm `APP_ENV=preview` and expected Staging origins.
- [ ] Confirm required secret *names* exist in the Staging Worker without displaying secret values.
- [ ] Run Wrangler dry-run only; do not run deploy.
- [ ] Review pending migrations and rollback scripts; do not apply them.
- [ ] Confirm no workflow or command targets Production.

## Deterministic E2E / integration tests that do not write remote data

The GitHub Actions workflow runs the API test suite with no Preview URL environment variables. Tests that require a remote Preview URL are skipped in that context.

The explicit Auth/Session integration tests use local mocks and database stubs:

```bash
cd workers/api
npm test
node --test test/auth.integration.test.js test/auth-revocation.integration.test.js
```

These tests can validate mocked OAuth exchange, session creation/revocation, CSRF, and role-related code paths without contacting Google or a deployed database. They are not proof of real Google OAuth or Cloudflare D1 runtime behavior.

## Read-only Staging smoke-test plan (requires separate Staging approval)

After the Staging deployment is separately approved and completed, the following checks are intended to be read-only:

1. `GET /api/health` — expect service `kp-exam-api`, database `connected`, environment `preview`.
2. `GET /api/exam-years` from the approved Frontend Origin — verify response and CORS headers.
3. `GET /api/catalog` — verify subject groups and subcategories are returned.
4. `GET /api/exam-sets` — verify active exam sets are returned.
5. `GET /api/attempts` without a session — expect `401`.
6. `GET /api/auth/session` without a session — expect unauthenticated response.
7. Frontend static asset requests — verify expected JS/CSS assets are served.

Do not run `POST /auth/google/start`, OAuth callback, login/logout, Attempt creation, answer autosave, submit, admin writes, or migration commands as part of a read-only smoke test. OAuth start can create a state record; the other operations may create or mutate session/attempt data.

## Authenticated E2E plan (requires a separate approval for test-data writes)

Real Google Login, Session, User/Admin authorization, Attempt start, answer save, Submit, and Result require a dedicated Staging test account and explicit approval for the resulting test data. Use a disposable Staging account and clearly identified test attempts. Never use Production accounts or Production data.

Required assertions:

- Google OAuth state/nonce and callback validation.
- Session cookie flags, expiry, logout, and revocation.
- User cannot access Admin-only endpoints; Admin can access authorized endpoints.
- CSRF and Origin enforcement on mutations.
- Attempt owner isolation and prevention of cross-user access.
- No answer key or explanation before Submit.
- Server-side score and section pass criteria after Submit.
- Full Simulation snapshot order and Blueprint section/topic allocation.
- No duplicate answers or duplicate submissions.

## Migration gate

Migrations 0014 and 0015 are present in the Practice Bank PR branch, not proven applied to the Staging D1 database by GitHub source inspection alone.

Before applying them:

- [ ] Inspect the actual Staging D1 schema read-only.
- [ ] Review migration SQL and rollback/restore strategy.
- [ ] Check migration history and current schema version.
- [ ] Verify idempotency/constraints and data impact.
- [ ] Present the exact SQL and expected effects for separate approval.

Do not apply Migration 0014/0015 or import question data under this runbook.

## Completion evidence

Record only non-sensitive evidence:

- GitHub PR and commit SHA.
- CI run URL and job conclusions.
- Staging health status and timestamp.
- Migration version/status (not row contents containing personal data).
- Test case pass/fail counts.
- Any skipped test and why it was skipped.

Never record tokens, cookie values, secret values, OAuth codes, user email addresses, or personal data.
