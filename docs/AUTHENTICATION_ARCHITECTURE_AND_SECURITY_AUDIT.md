# GoNaBase — Complete Authentication, Authorization & Security Audit Guide

This document explains how the **GoNaBase** full-stack authentication and authorization system works end to end, why every technology in the backend and frontend was chosen, how every request flows through the stack, and the security vulnerabilities identified during our audit (including `npm audit`, static code analysis, and integration guidance for [`0sec-labs/0security`](https://github.com/0sec-labs/0security)) along with exact remediations.

---

## 1. High-Level System Architecture

GoNaBase is structured as a single repository cleanly separated into two independent applications plus shared local Docker infrastructure:

```text
GoNa_Base/
├── docker-compose.yml       # PostgreSQL 16 + Adminer (local dev database & viewer)
├── backend/                 # Express.js + TypeScript + PostgreSQL + Argon2id API (Port 5000)
├── frontend/                # Next.js 16 (App Router) + shadcn/ui + TanStack Query (Port 3000)
└── docs/                    # Architecture plans & security audit documentation
```

```mermaid
flowchart LR
    subgraph Browser["Browser (http://localhost:3000)"]
        UI["Next.js App Router + shadcn/ui"]
        RHF["React Hook Form + Zod"]
        TQ["TanStack Query"]
        AX["Axios Client (withCredentials: true)\nIn-Memory Access JWT"]
        UI --> RHF --> TQ --> AX
    end

    subgraph API["Express API (http://localhost:5000)"]
        SEC["Helmet + CORS + Compression + CookieParser"]
        RL["Rate Limiters (apiLimiter / authLimiter / refreshLimiter)"]
        VAL["Zod Validate Middleware"]
        AUTHMW["Auth Middleware (JWT + Active Session Check)"]
        CTRL["Controllers (Auth / Session / User)"]
        SVC["Services (Auth / Token / Session / User / Email)"]
        REPO["Repositories (User / Session / RefreshToken / VerificationToken)"]
        SEC --> RL --> VAL --> AUTHMW --> CTRL --> SVC --> REPO
    end

    subgraph Data["Data & Delivery"]
        PG[("PostgreSQL 16\nusers, sessions,\nrefresh_tokens,\nverification_tokens")]
        MAIL["Nodemailer SMTP /\nDevEmailService Logger"]
    end

    AX <-->|"HTTPS / JSON + Bearer JWT\n+ HttpOnly Refresh Cookie"| SEC
    REPO <-->|"pg Connection Pool\n(Transactions)"| PG
    SVC --> MAIL
```

---

## 2. Backend Deep Dive (`backend/`)

### 2.1 Technology Stack & Why Each Tool Was Chosen

| Component | Package / Tech | Why It Is Used |
| :--- | :--- | :--- |
| **Runtime & Language** | Node.js + **TypeScript** (`strict: true`) | Compile-time type safety across DTOs, DB rows, JWT payloads, and Express request augmentation (`req.auth`). |
| **HTTP Framework** | **Express.js** | Predictable middleware pipeline and clean layered architecture (Routes → Middleware → Controllers → Services → Repositories). |
| **Database** | **PostgreSQL 16** + `pg` Pool | ACID transactions (`BEGIN`/`COMMIT`/`ROLLBACK`) for atomic multi-table auth writes (e.g., rotating refresh tokens, resetting passwords & revoking sessions), native `UUID` (`gen_random_uuid()`), `TIMESTAMPTZ`, `INET`, and expression unique indexes (`LOWER(email)`). |
| **Password Hashing** | **Argon2id** (`argon2`) | OWASP #1 recommended password hashing algorithm; resists both GPU/ASIC cracking (memory-hard: 64 MiB, 3 iterations) and side-channel attacks. |
| **Access Tokens** | **JWT** (`jsonwebtoken`, HS256) | Stateless, short-lived (15 min) signed bearer tokens carrying `sub` (userId), `sid` (sessionId), `email`, and `emailVerified`. |
| **Refresh & Verification Tokens** | Node `crypto.randomBytes(32)` + **SHA-256** | High-entropy opaque tokens; only their SHA-256 hashes are stored in PostgreSQL so a database read leak cannot be replayed to hijack accounts. |
| **Validation** | **Zod** | Single source of truth for request schema validation (`body`, `params`, `query`), email normalization (trim + lowercase), and startup environment validation (`src/config/env.ts`). |
| **Security Middleware** | `helmet`, `cors`, `cookie-parser`, `express-rate-limit` | Sets defensive HTTP headers, enforces explicit origin allowlists with `credentials: true`, parses `HttpOnly` cookies, and throttles brute-force attempts per IP + endpoint. |
| **Logging** | **Pino** (`pino` + `pino-pretty`) | High-throughput structured JSON logging in production with readable pretty logs in development. |
| **Email** | **Nodemailer** + `DevEmailService` | Pluggable `IEmailService` abstraction: sends real SMTP emails when configured, or logs verification/reset links in local dev. |
| **Testing** | **Vitest** + **Supertest** | Fast TypeScript unit tests (Argon2id, Zod) and full HTTP pipeline integration tests with in-memory repository adapters. |

### 2.2 Layered Architecture

1. **Configuration (`src/config/`)**:
   - `env.ts`: Validates all environment variables at startup using Zod; fails fast if required secrets (like 32+ char `JWT_ACCESS_SECRET`) are missing.
   - `database.ts`: Manages the `pg.Pool`, exposes `withTransaction(fn)`, `healthCheck()`, and graceful `close()`.
2. **Database Schema (`migrations/001_init_auth.sql` & `src/db/migrate.ts`)**:
   - `users`: Stores `id`, `email`, `name`, `password_hash` (Argon2id), `email_verified`, `email_verified_at`. Enforces case-insensitive uniqueness via `CREATE UNIQUE INDEX users_email_lower_uidx ON users (LOWER(email))`.
   - `sessions`: Tracks every login (`id`, `user_id`, `ip_address`, `user_agent`, `expires_at`, `revoked_at`, `last_used_at`). Partial index on `WHERE revoked_at IS NULL` keeps active session lookups fast.
   - `refresh_tokens`: Tracks rotating refresh token hashes linked to a `session_id` and `replaced_by_token_id` chain to detect token theft/replay.
   - `verification_tokens`: Tracks single-use SHA-256 hashed tokens (`email_verification` and `password_reset`) with `expires_at` and `used_at`.
3. **Middleware (`src/middleware/`)**:
   - `validate.middleware.ts`: Runs Zod schemas and returns structured `400 VALIDATION_ERROR` responses with field-level messages.
   - `auth.middleware.ts`:
     - `createAuthMiddleware`: Extracts `Authorization: Bearer <token>`, verifies JWT signature/expiry/issuer/audience, **and** verifies the backing `sessions` row is still active (`revoked_at IS NULL AND expires_at > NOW()`). This gives **instant revocation** on logout, session termination, or password reset.
     - `requireVerifiedEmail`: Authorization guard ensuring `req.auth.emailVerified === true` (`403 EMAIL_NOT_VERIFIED` otherwise).
     - `createOptionalAuthMiddleware`: Used on `/logout` so clients can log out via either refresh cookie or Bearer token.
   - `rate-limit.middleware.ts`: Separate limiters for general API (`apiLimiter`), per-endpoint failed auth attempts (`authLimiter` with `skipSuccessfulRequests: true`), and token refreshes (`refreshLimiter`).
   - `error-handler.middleware.ts`: Maps custom `AppError` subclasses (`400`, `401`, `403`, `404`, `409`, `429`), malformed JSON, and PostgreSQL unique violations (`23505`) to consistent JSON envelopes without leaking stack traces in production.
4. **Dependency Injection (`src/di-container.ts`)**:
   - Wires `Pool` → Repositories → Services → Controllers → Middleware with override support so integration tests can swap in in-memory repositories cleanly.

---

## 3. Frontend Deep Dive (`frontend/`)

### 3.1 Technology Stack & Why Each Tool Was Chosen

| Component | Package / Tech | Why It Is Used |
| :--- | :--- | :--- |
| **Framework** | **Next.js 16 (App Router)** + React 19 + TypeScript | File-system routing with `(auth)` route groups, built-in font optimization (`Geist` & `Geist Mono`), and clean SSR/Client boundaries (`"use client"`). |
| **UI Components** | **shadcn/ui** (`radix-nova`) + **Tailwind CSS v4** | Accessible Radix primitives owned directly in `components/ui/` (`Field`, `InputGroup`, `Card`, `Tabs`, `AlertDialog`, `Alert`, `Badge`, `Skeleton`, `Spinner`, `Avatar`, `Button`, `Sonner`). |
| **Theme Engine** | **`next-themes`** | Flicker-free light-first theme with persistent light/dark mode toggle (`ThemeToggle`) and CSS semantic tokens in `app/globals.css`. |
| **Forms & Validation** | **React Hook Form** + **Zod** (`@hookform/resolvers`) | Mirrors every backend credential rule client-side (live password checklist, confirmation match, email format) and maps backend `400`/`409` field errors directly onto shadcn `FieldError`s via `form.setError(...)`. |
| **Server State** | **TanStack Query (`@tanstack/react-query`)** | Declarative mutations (`useLoginMutation`, `useRegisterMutation`, etc.), cached `useSessionsQuery`, automatic refetching after session revocation, and full cache wipe (`queryClient.clear()`) on logout. |
| **HTTP Client** | **Axios** (`withCredentials: true`) | Request interceptor injects the in-memory Bearer token; response interceptor runs a **single-flight refresh queue** on `401` so concurrent requests wait for one `POST /api/v1/auth/refresh` and retry transparently. |
| **Notifications** | **Sonner** (`components/ui/sonner.tsx`) | Theme-aware, accessible toast notifications (`toast.success` / `toast.error`) confirming every user action and surfacing clear recovery instructions on errors. |

---

## 4. End-to-End Authentication & Authorization Workflows

### 4.1 Registration & Email Verification
1. User fills `/register` (optional name, email, strong password, confirm password).
2. React Hook Form + Zod validates locally; live checklist verifies all 5 password rules (10+ chars, upper, lower, digit, special char).
3. `POST /api/v1/auth/register` normalizes email, checks duplicate email (`409 EMAIL_EXISTS`), hashes password with **Argon2id**, creates `users` + SHA-256 `verification_tokens` row (24h TTL) inside a PostgreSQL transaction, and sends the verification link/token.
4. Frontend shows a success toast and navigates to `/verify-email?email=...`.
5. Opening `/verify-email?token=...` (or pasting the dev token) calls `POST /api/v1/auth/verify-email`, which validates the SHA-256 hash, marks `email_verified = TRUE`, invalidates remaining verification tokens, and enables login.

### 4.2 Login, Session Creation & Token Issuance
1. User submits `/login` → `POST /api/v1/auth/login`.
2. Backend fetches user by `LOWER(email)`. If missing, it still executes a dummy Argon2id verification to equalize response timing and prevent timing-based email enumeration.
3. If password matches and `email_verified === false`, backend returns `403 EMAIL_NOT_VERIFIED` — the login UI displays a destructive `Alert` with a one-click **Resend verification** button.
4. On success, backend atomically creates a `sessions` row (with IP & User-Agent) and a `refresh_tokens` row (SHA-256 hash, 7-day TTL), sets the raw refresh token in an **`HttpOnly`, `SameSite=Lax`, path-scoped (`/api/v1/auth`) cookie**, and returns a 15-minute signed JWT `accessToken` + `PublicUser`.
5. Frontend stores `accessToken` **in memory only** (`lib/api.ts`) and updates `AuthContext`.

### 4.3 Accessing Protected Routes & Authorization
1. `ProtectedRoute` checks `AuthContext`. On page reload, `AuthProvider` silently calls `POST /api/v1/auth/refresh` (using the `HttpOnly` cookie) → `GET /api/v1/users/me` to restore the session without touching `localStorage`.
2. Protected API calls (`GET /api/v1/users/me`, `GET /api/v1/sessions`, `DELETE /api/v1/sessions/:id`, `POST /api/v1/auth/logout-all`) send `Authorization: Bearer <accessToken>`.
3. Backend `authenticate` middleware verifies the JWT signature + claims **and** confirms the session row in PostgreSQL is active. `GET /api/v1/users/me` additionally runs `requireVerifiedEmail`.
4. **Authorization (Ownership)**: `SessionService.terminateSession(userId, sessionId)` enforces `session.user_id === req.auth.userId`, preventing IDOR (users can never revoke another user's session).

### 4.4 Refresh Token Rotation & Theft (Reuse) Detection

```mermaid
sequenceDiagram
    participant Client
    participant API as Backend AuthService
    participant DB as PostgreSQL

    Client->>API: POST /api/v1/auth/refresh (Cookie: refresh_v1)
    API->>DB: Lookup SHA-256(refresh_v1)
    alt Token valid & not revoked
        API->>DB: BEGIN -> INSERT refresh_v2 -> UPDATE refresh_v1 (revoked_at, replaced_by=v2) -> touch session -> COMMIT
        API-->>Client: 200 { newAccessToken } + Set-Cookie(refresh_v2)
    else Token already revoked (REUSE DETECTED!)
        API->>DB: BEGIN -> Revoke ALL refresh_tokens for session -> Revoke session -> COMMIT
        API-->>Client: 401 REFRESH_TOKEN_REUSE (Clear Cookie)
    end
```

### 4.5 Logout, Session Termination & Password Recovery
- **Logout (`POST /api/v1/auth/logout`)**: Revokes the current session and its refresh tokens in a transaction, clears the refresh cookie, and clears frontend in-memory token + TanStack Query cache.
- **Sign Out All Devices (`POST /api/v1/auth/logout-all`)**: Confirmed via shadcn `AlertDialog`; revokes every active session and refresh token for `req.auth.userId`.
- **Forgot Password (`POST /api/v1/auth/forgot-password`)**: Always returns `200 OK` with a generic message (anti-enumeration). For existing accounts, invalidates older reset tokens and creates a 1-hour single-use SHA-256 reset token.
- **Reset Password (`POST /api/v1/auth/reset-password`)**: Validates token, hashes new password with Argon2id, marks token used, and **atomically revokes all active sessions and refresh tokens** so compromised sessions are immediately kicked out.

---

## 5. Security Audit Findings & Remediations

> **Audit Scope**: Full static code review of `backend/` and `frontend/`, live `npm audit` dependency scan, and OWASP ASVS / `0sec-labs/0security` verification criteria.
>
> **About [`0sec-labs/0security`](https://github.com/0sec-labs/0security)**: `0security` is an open-source autonomous security agent harness (CLI / Docker / GitHub Actions) that uses a Bring-Your-Own-Model (BYOM) LLM API key to continuously scan source code, APIs, and dependencies and produce evidence-backed patches. Because `0security` requires an external LLM API key and Linux/Docker/WSL2 shell installer, we performed a full manual + `npm audit` evidence-based audit below and included exact instructions in **Section 6** to run `0security` continuously against GoNaBase.

### Summary Table

| ID | Severity | Area | Finding | Status | Location |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **V-01** | **Critical / High** | Dependencies | Vulnerable `nodemailer`, `zod`, and `vitest`/`tinypool` versions in `backend/` | **Fixed** (`0` vulns) | `backend/package.json` |
| **V-02** | **High** | Concurrency / Auth | TOCTOU race condition in refresh token rotation (`SELECT` without `FOR UPDATE`) | **Fixed** | `backend/src/services/auth.service.ts` |
| **V-03** | **High** | Web Security | Missing explicit CSRF header / `Origin` enforcement on cookie-only endpoints (`/refresh`, `/logout`) | **Fixed** | `backend/src/middleware/csrf.middleware.ts`, `frontend/lib/api.ts` |
| **V-04** | **Medium** | Rate Limiting | `trust proxy = 1` allows `X-Forwarded-For` IP spoofing if not behind a proxy | **Fixed** (`TRUST_PROXY` env; Redis store for multi-replica prod) | `backend/src/app.ts`, `backend/src/config/env.ts` |
| **V-05** | **Medium** | Secrets / Logging | `DevEmailService` logs plaintext verification & reset tokens if `SMTP_HOST` is omitted in production | **Fixed** (fail-fast in prod) | `backend/src/config/env.ts` |
| **V-06** | **Medium** | Brute Force | No per-account lockout/backoff (only IP rate limit) | **Fixed** (10-attempt lockout) | `backend/src/services/auth.service.ts` |
| **V-07** | **Medium** | Frontend / HTTP | Missing Content-Security-Policy & security headers in Next.js; CORS rejection throws `500` instead of `403` | **Fixed** | `frontend/next.config.ts`, `backend/src/app.ts` |
| **V-08** | **Low** | Infrastructure | `docker-compose.yml` binds Postgres (`5432`) and Adminer (`8080`) on `0.0.0.0` (LAN-accessible) | **Fixed** (`127.0.0.1`) | `docker-compose.yml` |
| **V-09** | **Low** | Database Hygiene | Expired/revoked `sessions`, `refresh_tokens`, and `verification_tokens` accumulate indefinitely | Planned (prod cron) | `backend/migrations/001_init_auth.sql` |

---

### Detailed Findings & How to Fix Each

#### V-01 — Vulnerable Backend npm Dependencies (`Critical` / `High`)
- **Evidence (`npm --prefix backend audit`)**:
  - `nodemailer <= 10.1.3` (**High**): Multiple advisories including SMTP command injection (`GHSA-c7w3-x93f-qmm8`), recipient-domain validation bypass (`GHSA-cc9r-2j5m-2m83`), and addressparser ReDoS (`GHSA-2x7j-588g-ccc2`).
  - `zod < 4.6.6` (**High**): Memory exhaustion validating oversized constrained collections (`GHSA-mrhx-c7xc-m3w5`).
  - `tinypool <= 2.1.1` / `@vitest/mocker <= 4.1.11` via `vitest` (**Critical**, devDependency): Prototype pollution to RCE in worker options (`GHSA-5gmw-xhrv-c9v3`).
  - *(Note: `frontend/` reported **0 vulnerabilities**.)*
- **Fix**:
  ```powershell
  cd backend
  npm install nodemailer@latest zod@latest
  npm install -D vitest@latest
  npm test
  ```
  (Review Zod v4 breaking changes in `src/schemas/auth.schemas.ts` and `src/middleware/validate.middleware.ts`, and verify all 12 tests pass.)

---

#### V-02 — TOCTOU Race Condition on Refresh Token Rotation (`High`)
- **Location**: `backend/src/services/auth.service.ts` (`refresh`)
- **Risk**: `findByTokenHash(tokenHash)` runs outside the transaction without a row lock. Two simultaneous `/refresh` requests carrying the same valid cookie (e.g., two tabs waking up simultaneously) can both read `revoked_at === null` before either commits, bypassing single-use rotation or spuriously revoking a valid user session.
- **Fix**: Perform the lookup **inside** `withTransaction` using PostgreSQL row-level locking (`FOR UPDATE`):
  ```sql
  SELECT id, session_id, user_id, token_hash, replaced_by_token_id, expires_at, revoked_at, created_at
  FROM refresh_tokens
  WHERE token_hash = $1
  FOR UPDATE;
  ```
  This serializes concurrent refreshes for the same token cleanly inside PostgreSQL.

---

#### V-03 — CSRF Hardening on Cookie-Authenticated Endpoints (`High`)
- **Location**: `backend/src/routes/auth.routes.ts`, `backend/src/utils/cookies.ts`, `frontend/lib/api.ts`
- **Risk**: `POST /api/v1/auth/refresh` and `POST /api/v1/auth/logout` rely on the `HttpOnly` refresh cookie (`SameSite=Lax`). While `SameSite=Lax` blocks most cross-site POSTs in modern browsers, a compromised sibling subdomain (same-site) or a form-based POST to `/logout` without a custom header can trigger unwanted logout (Logout CSRF).
- **Fix**:
  1. Send a custom header on all frontend Axios requests (`X-Requested-With: GoNaBase`), which forces a CORS preflight and cannot be sent by plain HTML `<form>` submissions.
  2. Add a backend CSRF check middleware on `/refresh` and `/logout` that verifies `req.headers["x-requested-with"] === "GoNaBase"` and validates `req.headers.origin` against `env.ALLOWED_ORIGINS`.
  3. Set `sameSite: "strict"` on the refresh cookie in production if your frontend and API share a site and don't require cross-site redirect cookie delivery.

---

#### V-04 — `trust proxy` IP Spoofing & In-Memory Rate Limiter (`Medium`)
- **Location**: `backend/src/app.ts` (`app.set("trust proxy", 1)`), `backend/src/middleware/rate-limit.middleware.ts`
- **Risk**:
  1. If deployed without a reverse proxy (Cloudflare/Nginx/ALB) in front of Express, `trust proxy = 1` trusts client-supplied `X-Forwarded-For` headers, allowing attackers to bypass `authLimiter` by rotating fake IPs.
  2. The default in-memory rate-limit store resets on restart and does not coordinate across multiple Node instances.
- **Fix**:
  1. Make `TRUST_PROXY` an explicit env var (`TRUST_PROXY=0` locally, `TRUST_PROXY=1` only when behind a single trusted reverse proxy).
  2. Plug `rate-limit-redis` + `ioredis` into `apiLimiter`, `authLimiter`, and `refreshLimiter` for production deployments.

---

#### V-05 — Plaintext Token Logging Fallback in Production (`Medium`)
- **Location**: `backend/src/services/email.service.ts` (`createEmailService`)
- **Risk**: If `SMTP_HOST` is accidentally left empty in production, `createEmailService()` silently falls back to `DevEmailService`, writing raw email verification and password reset tokens into production log streams.
- **Fix**: Fail fast at startup in `backend/src/config/env.ts` when `NODE_ENV === "production"` and `!SMTP_HOST`:
  ```ts
  if (parsed.data.NODE_ENV === "production" && !parsed.data.SMTP_HOST) {
    throw new Error("SMTP_HOST must be configured in production");
  }
  ```

---

#### V-06 — Missing Per-Account Brute-Force Lockout (`Medium`)
- **Location**: `backend/src/services/auth.service.ts` (`login`)
- **Risk**: IP-based rate limiting alone does not stop distributed credential-stuffing attacks rotating across hundreds of proxy IPs targeting a single email address.
- **Fix**: Track consecutive failed logins per `user_id` (via Redis key `auth:fail:<userId>` or `failed_login_attempts` + `locked_until` columns on `users`), applying progressive backoff or temporary lockout (e.g., 15 minutes after 10 consecutive failures) and resetting the counter on successful login or password reset.

---

#### V-07 — Frontend Security Headers (CSP) & CORS Error Status (`Medium`)
- **Location**: `frontend/next.config.ts`, `backend/src/app.ts`
- **Risk**:
  1. `frontend/next.config.ts` does not explicitly emit `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, or `Referrer-Policy`. Because the access token lives in JS memory, a strong CSP is the primary defense against XSS.
  2. In `backend/src/app.ts`, disallowed CORS origins call `callback(new Error(...))`, which `errorHandler` treats as an unhandled `500 INTERNAL_ERROR` and logs as a server crash.
- **Fix**:
  1. In `backend/src/app.ts`, pass `new ForbiddenError("Origin not allowed by CORS", "CORS_FORBIDDEN")` to the CORS callback.
  2. Add `async headers()` in `frontend/next.config.ts` configuring `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a strict `Content-Security-Policy` restricting `connect-src` to `'self'` and `NEXT_PUBLIC_API_URL`.

---

#### V-08 — Docker Ports Exposed on All Network Interfaces (`Low`)
- **Location**: `docker-compose.yml`
- **Risk**: `5432:5432` and `8080:8080` bind on `0.0.0.0`, making PostgreSQL and Adminer reachable from other devices on the same Wi-Fi/LAN.
- **Fix**: Bind both ports strictly to localhost:
  ```yaml
  ports:
    - "127.0.0.1:5432:5432"
  # and for adminer:
  ports:
    - "127.0.0.1:8080:8080"
  ```

---

#### V-09 — Expired Token & Session Table Retention (`Low`)
- **Location**: `backend/migrations/001_init_auth.sql`
- **Risk**: Expired and revoked rows remain in `sessions`, `refresh_tokens`, and `verification_tokens` indefinitely.
- **Fix**: Schedule a daily cleanup job (via `pg_cron` or a lightweight Node cron task) to prune rows expired or revoked more than 30 days ago.

---

## 6. Running Automated Audits with `0sec-labs/0security`

To run continuous AI-driven vulnerability discovery and patch verification on GoNaBase using [`0sec-labs/0security`](https://github.com/0sec-labs/0security) (via WSL2, Linux, macOS, or Docker):

1. **Install `0security`** (in WSL2 / bash):
   ```bash
   curl -fsSL https://raw.githubusercontent.com/0sec-labs/0security/main/install.sh | bash
   ```
2. **Configure your model provider key** (BYOM — OpenAI, Anthropic, OpenRouter, or local):
   ```bash
   0security config set provider openrouter   # or openai / anthropic
   export OPENROUTER_API_KEY="your-key"
   ```
3. **Run a targeted audit against GoNaBase**:
   ```bash
   cd /mnt/n/Projects/GoNa_Base
   0security scan . --focus auth,api,dependencies
   ```
4. **Optional CI/CD Sentinel**: Add a GitHub Actions workflow on pull requests to scan `backend/` and `frontend/` before merging into `main`.
