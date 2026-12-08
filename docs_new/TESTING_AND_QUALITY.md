# 16. Testing & Quality

## Backend Testing (`backend/vitest.config.ts`)

GoNaBase uses **Vitest (`^5.1.2`)** and **Supertest (`^7.0.0`)** for unit and HTTP integration testing.

### How Integration Tests Work Without PostgreSQL
Because `backend/src/di-container.ts` accepts `ContainerOverrides`, `backend/tests/helpers/in-memory-stores.ts` implements in-memory equivalents of all 10 repositories (`InMemoryUserRepository`, `InMemorySessionRepository`, etc.) plus `MockEmailService` (which captures sent verification tokens, OTPs, reset tokens, and invitations for assertions). This allows `supertest` to exercise the full Express middleware, Zod validation, JWT/cookie, controller, and service layers in seconds without a running Postgres container.

### Test Suites
- **Unit Tests (`backend/tests/unit/`):**
  - `crypto.test.ts` — Argon2id hashing/verification, SHA-256 token hashing, AES-256-GCM encryption + tamper detection, OTPs, PKCE pairs, recovery codes.
  - `device.test.ts` — `parseDeviceMeta()` across desktop, mobile, and null User-Agent headers.
  - `schemas.test.ts` — `registerSchema` email normalization & password complexity, `sessionIdParamSchema` UUID check.
- **Integration Tests (`backend/tests/integration/`):**
  - `auth.routes.test.ts` — `/health`, registration, duplicate email `409`, email verification gate, refresh token rotation & reuse revocation, session management, forgot/reset password, CSRF header check, CORS `403`.
  - `advanced-auth.routes.test.ts` — Google/GitHub OAuth PKCE & unlink guard, Email OTP (with 5-attempt lockout) & Magic Link, TOTP MFA + replay prevention + recovery codes + 30d trusted devices, device revocation, login history.
  - `identity.routes.test.ts` — Profile, avatar upload/remove, email change, password update, self-delete, admin RBAC, search/filter, suspension.
  - `organization.routes.test.ts` — Org CRUD, tenant switching, invitations, role assignment, customizable permissions matrix, ownership transfer, activity logs.
  - `developer.routes.test.ts` — Developer onboarding, app CRUD, API key create/rotate/revoke, domains/redirects, SDK routes, analytics, auth events.

### Running Checks

```bash
# Backend
cd backend
npm run typecheck   # tsc --noEmit (note: excludes tests/ per tsconfig.json)
npm test            # vitest run

# Frontend
cd frontend
npm run typecheck   # tsc --noEmit
npm run lint        # eslint (Next.js core-web-vitals + typescript)
npm run build       # next build --webpack
```

> **Note on `identity.routes.test.ts`:** If `CLOUDINARY_*` environment variables are set in `backend/.env`, `CloudinaryAvatarStorageService` uploads to Cloudinary during tests and returns a `https://res.cloudinary.com/...` URL, which causes the test's assertion expecting a raw `data:image/png;base64,...` URL to fail unless `avatarStorage` is mocked or Cloudinary env vars are unset in test runs.
