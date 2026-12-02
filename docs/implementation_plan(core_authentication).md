# GoNaBase Authentication Backend — Implementation Plan

## Goal Description

Build the production-ready foundation of **GoNaBase**'s authentication backend in TypeScript using Express.js, PostgreSQL (`pg` connection pool + SQL migrations), and the layered architecture and security patterns from `nodejs-backend-patterns`.

### Feature Checklist
- [x] User registration with email and password (`POST /api/v1/auth/register`)
- [x] User login and logout (`POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `POST /api/v1/auth/logout-all`)
- [x] Password hashing using **Argon2id** (OWASP-recommended cost parameters)
- [x] Email verification (`POST /api/v1/auth/verify-email`, `POST /api/v1/auth/resend-verification`)
- [x] Forgot password (`POST /api/v1/auth/forgot-password`)
- [x] Password reset (`POST /api/v1/auth/reset-password`)
- [x] Access token generation (short-lived JWT, Bearer header)
- [x] Refresh token management (`HttpOnly` secure cookie, rotation on refresh, reuse detection)
- [x] Session creation and termination (`GET /api/v1/sessions`, `DELETE /api/v1/sessions/:sessionId`, `DELETE /api/v1/sessions`)
- [x] Protected routes (`GET /api/v1/users/me`, session management routes)
- [x] Authentication middleware (`authenticate`, `requireVerifiedEmail`)
- [x] Input validation (Zod schemas + `validate` middleware)
- [x] Duplicate email detection (case-insensitive `LOWER(email)` unique index + `409 Conflict` handling)

---

## User Review Required

> [!IMPORTANT]
> **Security & Behavioral Defaults** — Please review these decisions before I begin writing code:
> 1. **Email Verification Enforcement on Login**: Users can register and receive a verification email immediately. By default, `POST /api/v1/auth/login` will **require** a verified email (`403 Forbidden` with code `EMAIL_NOT_VERIFIED` if unverified), and a `POST /api/v1/auth/resend-verification` endpoint is provided. Let me know if you prefer allowing unverified users to log in and gating only specific routes with `requireVerifiedEmail`.
> 2. **Refresh Token Reuse Detection**: Refresh tokens are rotated on every `/refresh` call. If a previously rotated (revoked) refresh token is presented again, the system treats it as potential token theft and **revokes the entire session** (and all its refresh tokens).
> 3. **Password Reset Invalidates All Sessions**: Completing `/reset-password` atomically updates the Argon2id password hash, marks the reset token as used, and revokes all active sessions and refresh tokens for that user inside a PostgreSQL transaction.
> 4. **Anti-Enumeration on Forgot Password**: `POST /api/v1/auth/forgot-password` always returns `200 OK` with a generic message regardless of whether the email exists, preventing account enumeration.

---

## Architecture Overview

```mermaid
flowchart LR
    Client["Client (Web / API)"] --> MW["Security & Rate Limit Middleware"]
    MW --> Routes["Express Routes (/api/v1/*)"]
    Routes --> Val["Zod Validation Middleware"]
    Val --> AuthMW["Auth Middleware (JWT + Session Check)"]
    AuthMW --> Ctrl["Controllers"]
    Ctrl --> Svc["Services (Auth, Session, User, Email, Token)"]
    Svc --> Repo["Repositories (User, Session, RefreshToken, VerificationToken)"]
    Repo --> PG[("PostgreSQL Pool")]
    Svc --> Mail["Nodemailer / Ethereal Dev Logger"]
```

### Database Schema (`migrations/001_init_auth.sql`)

```mermaid
erDiagram
    users ||--o{ sessions : "has many"
    users ||--o{ verification_tokens : "has many"
    sessions ||--o{ refresh_tokens : "rotates"

    users {
        uuid id PK
        text email UK "UNIQUE on LOWER(email)"
        text name
        text password_hash "Argon2id"
        boolean email_verified
        timestamptz email_verified_at
        timestamptz created_at
        timestamptz updated_at
    }

    sessions {
        uuid id PK
        uuid user_id FK
        inet ip_address
        text user_agent
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz last_used_at
        timestamptz created_at
    }

    refresh_tokens {
        uuid id PK
        uuid session_id FK
        uuid user_id FK
        text token_hash UK "SHA-256 hex"
        uuid replaced_by_token_id FK
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }

    verification_tokens {
        uuid id PK
        uuid user_id FK
        text token_type "email_verification | password_reset"
        text token_hash UK "SHA-256 hex"
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
```

### API Surface

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Health check & PostgreSQL connectivity check |
| `POST` | `/api/v1/auth/register` | Public | Register with email, password, optional name; sends verification email |
| `POST` | `/api/v1/auth/verify-email` | Public | Verify email using one-time token |
| `POST` | `/api/v1/auth/resend-verification` | Public | Resend email verification link (rate-limited, anti-enumeration) |
| `POST` | `/api/v1/auth/login` | Public | Authenticate credentials, create session, issue access JWT + HttpOnly refresh cookie |
| `POST` | `/api/v1/auth/refresh` | Cookie | Rotate refresh token cookie & issue new access JWT (with reuse detection) |
| `POST` | `/api/v1/auth/logout` | Cookie / Bearer | Revoke current session & refresh tokens, clear cookie |
| `POST` | `/api/v1/auth/logout-all` | Bearer | Revoke all active sessions for the current user, clear cookie |
| `POST` | `/api/v1/auth/forgot-password` | Public | Generate password reset token & send email (anti-enumeration) |
| `POST` | `/api/v1/auth/reset-password` | Public | Verify reset token, hash new password (Argon2id), revoke all sessions |
| `GET` | `/api/v1/users/me` | Bearer | Protected route returning authenticated user profile |
| `GET` | `/api/v1/sessions` | Bearer | List active sessions for the authenticated user |
| `DELETE` | `/api/v1/sessions/:sessionId` | Bearer | Terminate a specific session owned by the authenticated user |

---

## Proposed Changes

### Project Scaffolding & Configuration

#### [NEW] `package.json`
- **Runtime dependencies**: `express`, `pg`, `argon2`, `jsonwebtoken`, `zod`, `helmet`, `cors`, `compression`, `cookie-parser`, `express-rate-limit`, `pino`, `pino-pretty`, `nodemailer`, `dotenv`
- **Dev dependencies**: `typescript`, `tsx`, `vitest`, `supertest`, `@types/express`, `@types/pg`, `@types/jsonwebtoken`, `@types/cors`, `@types/compression`, `@types/cookie-parser`, `@types/nodemailer`, `@types/supertest`, `@types/node`
- **Scripts**: `dev`, `build`, `start`, `migrate`, `test`, `test:watch`, `typecheck`

#### [NEW] `tsconfig.json`
- Strict TypeScript configuration (`strict: true`, `noUncheckedIndexedAccess: true`, `module: "NodeNext"`, `moduleResolution: "NodeNext"`, `outDir: "dist"`, `rootDir: "src"`).

#### [NEW] `.env.example` & `.gitignore`
- Documented environment variables (`PORT`, `NODE_ENV`, `APP_URL`, `ALLOWED_ORIGINS`, `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE`, `COOKIE_DOMAIN`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `LOG_LEVEL`).

#### [NEW] `docker-compose.yml`
- Local PostgreSQL 16 service (`gonabase-postgres`) with healthcheck and persistent volume for frictionless local development.

---

### Database & Migrations

#### [NEW] `migrations/001_init_auth.sql`
- Creates `users`, `sessions`, `refresh_tokens`, and `verification_tokens` tables using Postgres best practices:
  - `UUID` primary keys via `gen_random_uuid()`
  - `TIMESTAMPTZ` for all timestamps
  - `CREATE UNIQUE INDEX users_email_lower_uidx ON users (LOWER(email))` for case-insensitive duplicate email detection
  - Explicit indexes on all foreign keys (`sessions(user_id)`, `refresh_tokens(session_id)`, `refresh_tokens(user_id)`, `verification_tokens(user_id)`)
  - Partial indexes on active sessions (`WHERE revoked_at IS NULL`) and unused verification tokens (`WHERE used_at IS NULL`)
  - `updated_at` trigger on `users`

#### [NEW] `src/db/migrate.ts`
- Lightweight idempotent SQL migration runner that tracks applied files in a `schema_migrations` table and executes each migration in a transaction.

#### [NEW] `src/config/env.ts`
- Zod-validated environment configuration exported as a strongly typed `env` object. Fails fast at startup if required secrets (e.g., `JWT_ACCESS_SECRET` ≥ 32 chars, `DATABASE_URL`) are missing.

#### [NEW] `src/config/database.ts`
- `pg.Pool` configured from `env.DATABASE_URL` with connection pooling (`max: 20`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`), error listener, healthcheck helper, transaction helper (`withTransaction`), and `closeDatabase()` for graceful shutdown.

---

### Core Utilities & Types

#### [NEW] `src/types/auth.types.ts`
- Domain entities (`UserEntity`, `PublicUser`, `SessionEntity`, `RefreshTokenEntity`, `VerificationTokenEntity`), `AccessTokenPayload`, and Express `Request` augmentation (`req.auth = { userId, sessionId, email, emailVerified }`).

#### [NEW] `src/utils/errors.ts`
- Custom operational error hierarchy: `AppError`, `ValidationError` (400), `UnauthorizedError` (401), `ForbiddenError` (403), `NotFoundError` (404), `ConflictError` (409), `TooManyRequestsError` (429), each with optional machine-readable `code` and `errors` array.

#### [NEW] `src/utils/response.ts`
- Standardized `ApiResponse.success(res, data, message?, statusCode?)` and `ApiResponse.error(...)` helpers matching `nodejs-backend-patterns`.

#### [NEW] `src/utils/logger.ts`
- Structured `pino` logger (pretty-printed in development, JSON in production, silent in test unless configured).

#### [NEW] `src/utils/crypto.ts`
- **Argon2id hashing**: `hashPassword(plain)` and `verifyPassword(hash, plain)` using `argon2.argon2id` (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`).
- **Opaque token helpers**: `generateSecureToken(bytes = 32)` (returns base64url string) and `hashToken(token)` (SHA-256 hex digest) so raw refresh/verification/reset tokens are never stored in PostgreSQL.
- **Timing-safe comparison** helper where needed.

#### [NEW] `src/utils/cookies.ts`
- Helpers `setRefreshTokenCookie(res, token)` and `clearRefreshTokenCookie(res)` setting `httpOnly: true`, `secure: env.COOKIE_SECURE`, `sameSite: "lax"`, `path: "/api/v1/auth"`, and `maxAge` matching refresh token TTL.

---

### Validation Schemas & Middleware

#### [NEW] `src/schemas/auth.schemas.ts`
- Zod schemas for:
  - `registerSchema`: email (trimmed, lowercased, valid email), password (min 10 chars, uppercase, lowercase, digit, special char, max 128 chars), optional `name`
  - `loginSchema`: email, password
  - `verifyEmailSchema`: token (non-empty string)
  - `resendVerificationSchema`: email
  - `forgotPasswordSchema`: email
  - `resetPasswordSchema`: token + strong new password
  - `sessionIdParamSchema`: UUID `sessionId`

#### [NEW] `src/middleware/validate.middleware.ts`
- Generic Zod `validate(schema)` middleware parsing `{ body, query, params }`, writing coerced/normalized values back onto `req`, and forwarding formatted `ValidationError`s.

#### [NEW] `src/middleware/auth.middleware.ts`
- `createAuthMiddleware(sessionRepository, userRepository)`:
  - Extracts `Authorization: Bearer <token>`
  - Verifies JWT signature & expiration (`JWT_ACCESS_SECRET`)
  - Checks that `sessionId` in the token is active (not revoked and not expired) so session termination immediately invalidates access tokens
  - Attaches `req.auth`
- `requireVerifiedEmail`: guards routes that require `req.auth.emailVerified === true`.

#### [NEW] `src/middleware/rate-limit.middleware.ts`
- `apiLimiter` (general API protection) and `authLimiter` (strict rate limit on login, register, forgot-password, resend-verification), disabled or configurable in `test` env.

#### [NEW] `src/middleware/request-logger.middleware.ts`
- Structured request/response duration logging using `pino`.

#### [NEW] `src/middleware/error-handler.middleware.ts`
- Global Express error handler mapping `AppError`, Postgres `23505` unique violation fallback, malformed JSON body errors, and unexpected 500s (without leaking stack traces in production).

---

### Repository Layer (Data Access)

#### [NEW] `src/repositories/user.repository.ts`
- `create(data, client?)`, `findById(id)`, `findByEmail(email)` (queries `LOWER(email) = LOWER($1)`), `markEmailVerified(userId, client?)`, `updatePasswordHash(userId, passwordHash, client?)`.

#### [NEW] `src/repositories/session.repository.ts`
- `create(data, client?)`, `findById(id)`, `findActiveById(id)`, `findActiveByUserId(userId)`, `touchLastUsed(id)`, `revokeById(id, client?)`, `revokeAllForUser(userId, client?)`.

#### [NEW] `src/repositories/refresh-token.repository.ts`
- `create(data, client?)`, `findByTokenHash(tokenHash)`, `markRotated(tokenId, replacedByTokenId, client?)`, `revokeAllForSession(sessionId, client?)`, `revokeAllForUser(userId, client?)`.

#### [NEW] `src/repositories/verification-token.repository.ts`
- `create(data, client?)`, `findValidByHash(tokenHash, type)`, `markUsed(id, client?)`, `invalidateAllForUser(userId, type, client?)`.

---

### Service Layer (Business Logic)

#### [NEW] `src/services/token.service.ts`
- `signAccessToken(payload)` and `verifyAccessToken(token)` using `jsonwebtoken` with `HS256`, `issuer: "gonabase"`, `audience: "gonabase-api"`.
- `generateOpaqueToken()` returning `{ rawToken, tokenHash }`.

#### [NEW] `src/services/email.service.ts`
- `IEmailService` interface (`sendVerificationEmail`, `sendPasswordResetEmail`) with:
  - `SmtpEmailService` using `nodemailer` when SMTP credentials are configured
  - `DevEmailService` using `pino` structured logs (and optional Ethereal preview URL) in development so links/tokens are immediately testable without external SMTP setup.

#### [NEW] `src/services/auth.service.ts`
- `register(dto)`: normalizes email, checks duplicate email (`ConflictError`), hashes password with Argon2id, creates user + email verification token in a transaction, sends verification email.
- `verifyEmail(token)`: hashes token, validates unused & unexpired `email_verification` token, marks user verified + token used in a transaction.
- `resendVerification(email)`: silently succeeds if user doesn't exist or is already verified; otherwise invalidates old tokens, creates new token, sends email.
- `login(dto, meta)`: fetches user, verifies Argon2id hash (runs dummy verification if user missing to mitigate timing attacks), checks email verified, creates session + refresh token in a transaction, signs access JWT, returns `{ accessToken, refreshToken, user, session }`.
- `refresh(rawRefreshToken, meta)`: looks up hashed refresh token:
  - If already revoked/rotated → **reuse detected** → revokes entire session & all its refresh tokens, throws `UnauthorizedError`.
  - If expired or session revoked → throws `UnauthorizedError`.
  - Otherwise rotates token atomically in a transaction (`markRotated` + `create` new refresh token + `touchLastUsed`), signs new access JWT.
- `logout(rawRefreshToken?, sessionId?)`: revokes session & refresh tokens.
- `logoutAll(userId)`: revokes all sessions & refresh tokens for the user.
- `forgotPassword(email)`: anti-enumeration; if user exists, invalidates previous `password_reset` tokens, creates new token (1h TTL), sends reset email.
- `resetPassword(token, newPassword)`: validates `password_reset` token, hashes new password with Argon2id, atomically updates password hash, marks token used, and revokes all user sessions & refresh tokens.

#### [NEW] `src/services/session.service.ts`
- `listUserSessions(userId, currentSessionId)` — returns active sessions with `isCurrent` flag.
- `terminateSession(userId, sessionId)` — verifies ownership (`NotFoundError` if not found/not owned), revokes session & its refresh tokens.

#### [NEW] `src/services/user.service.ts`
- `getProfile(userId)` — returns `PublicUser` (never exposes `password_hash`).

---

### Controllers, Routes, DI Container & App Entrypoint

#### [NEW] `src/controllers/auth.controller.ts`
#### [NEW] `src/controllers/session.controller.ts`
#### [NEW] `src/controllers/user.controller.ts`
- Thin HTTP adapters delegating to services, setting/clearing `HttpOnly` refresh cookies, returning `ApiResponse.success(...)`.

#### [NEW] `src/routes/auth.routes.ts`
#### [NEW] `src/routes/session.routes.ts`
#### [NEW] `src/routes/user.routes.ts`
#### [NEW] `src/routes/index.ts`
- Mounts all v1 routes under `/api/v1`.

#### [NEW] `src/di-container.ts`
- Lightweight dependency injection container (following `nodejs-backend-patterns`) wiring `Pool`, repositories, services, middleware, and controllers, with override support for testing.

#### [NEW] `src/app.ts` & `src/server.ts`
- `createApp(deps?)` builds the configured Express app (`helmet`, `cors`, `compression`, `cookieParser`, `express.json`, request logger, `/health`, `/api/v1`, 404 handler, global error handler).
- `server.ts` boots the HTTP server and attaches `SIGINT` / `SIGTERM` graceful shutdown handlers closing the HTTP server and PostgreSQL pool.

---

## Verification Plan

### Automated Tests (`vitest` + `supertest`)
1. **TypeScript typechecking & build**:
   ```bash
   npm run typecheck
   npm run build
   ```
2. **Unit Tests** (`tests/unit/`):
   - `crypto.test.ts`: verifies Argon2id hash format (`$argon2id$`), password verification success/failure, SHA-256 token hashing determinism, and opaque token randomness.
   - `schemas.test.ts`: verifies Zod validation (email normalization, weak password rejection, UUID params).
   - `auth.service.test.ts`: tests all auth flows with in-memory/mocked repositories & email service:
     - Registration + duplicate email detection (`409 ConflictError`)
     - Email verification + expired/used token rejection
     - Login (valid credentials, invalid password, unverified email)
     - Refresh token rotation + **reuse detection revoking the entire session**
     - Logout & logout-all
     - Forgot password (anti-enumeration) & password reset (updates hash + revokes all sessions)
3. **HTTP / Middleware Integration Tests** (`tests/integration/auth.routes.test.ts`):
   - Uses `supertest` against `createApp()` with in-memory repository adapters to verify the full Express pipeline end-to-end:
     - Register → verify email → login (receives `Set-Cookie` HttpOnly refresh token + Bearer access token)
     - Access protected route `GET /api/v1/users/me` (200 with valid Bearer, 401 without/invalid/revoked session)
     - Refresh via cookie → receives rotated cookie & new access token → replaying old cookie revokes session
     - List & terminate sessions (`GET /api/v1/sessions`, `DELETE /api/v1/sessions/:id`)
     - Logout clears cookie and immediately invalidates the access token on protected routes
     - Forgot password → reset password → old password rejected, new password succeeds
   - Command:
     ```bash
     npm test
     ```

### Manual Verification (with Local Docker PostgreSQL)
1. Start PostgreSQL:
   ```bash
   docker compose up -d
   ```
2. Copy `.env.example` to `.env`, run migrations, and start the dev server:
   ```bash
   npm run migrate
   npm run dev
   ```
3. Verify `GET http://localhost:3000/health` returns `200 OK` with `"database": "connected"`, and exercise registration/login/refresh/protected routes via curl or Postman (verification & reset tokens printed in the dev console logger).
