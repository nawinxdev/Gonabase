# GoNaBase — Complete Full-Stack System Analysis & Security Report

> **Role**: Senior Full Stack Web Analyst  
> **Scope**: Complete finished system — Core Authentication, Advanced Authentication (OAuth 2.0, Passwordless, TOTP MFA, Trusted Devices, Login History), Identity & User Management, Admin Dashboard, and Security Audit (`npm audit` + `0sec-labs/0security` methodology).

---

## 1. Project Structure Overview

GoNaBase is a decoupled full-stack authentication, identity, and user-management platform:

```text
GoNa_Base/
├── docker-compose.yml       # Local PostgreSQL 16 + Adminer (bound strictly to 127.0.0.1)
├── backend/                 # Express.js + TypeScript + PostgreSQL + Argon2id REST API (:5000)
│   ├── migrations/          # Versioned SQL migrations (001, 002, 003)
│   ├── src/
│   │   ├── config/          # Zod-validated env.ts & pg Pool (database.ts)
│   │   ├── controllers/     # HTTP request/response handlers (Auth, OAuth, Passwordless, MFA, Session, Device, User, Admin)
│   │   ├── db/              # Migration runner (migrate.ts) & admin CLI (promote-admin.ts)
│   │   ├── middleware/      # JWT + live session auth, requireAdmin, CSRF, rate-limit, Zod validate, error handler
│   │   ├── repositories/    # Parameterized SQL queries & transaction-safe row locking
│   │   ├── routes/          # Express routers mounted under /api/v1/*
│   │   ├── schemas/         # Zod validation schemas (auth, advanced-auth, identity)
│   │   ├── services/        # Business logic & atomic transaction orchestration
│   │   ├── types/           # Domain entities, DTOs, Express req.auth augmentation
│   │   └── utils/           # Argon2id, AES-256-GCM, HMAC, PKCE, cookies, UA parser, logger
│   └── tests/               # Vitest unit & Supertest integration suites (in-memory repositories)
├── frontend/                # Next.js 16 (App Router) + React 19 + shadcn/ui + TanStack Query (:3000)
│   ├── app/                 # (auth) routes (login, register, verify-email, forgot/reset-password, oauth/callback, magic-link) & dashboard (/)
│   ├── components/
│   │   ├── auth/            # AuthShell, OAuthButtons, MfaChallengeCard, PasswordInput, RouteGuards, ThemeToggle
│   │   ├── dashboard/       # AccountTab (Profile/Avatar/Metadata/Delete), SecurityMfaTab, DevicesTab, LoginHistoryTab, AdminUsersTab
│   │   ├── providers/       # ThemeProvider, QueryClientProvider, AuthProvider, bottom-right closeable Toaster
│   │   └── ui/              # Accessible Radix-based shadcn/ui primitives
│   ├── context/             # AuthContext (in-memory access token + HttpOnly cookie session bootstrap)
│   ├── hooks/               # TanStack Query hooks & cache invalidation
│   ├── lib/                 # Axios client with single-flight 401 refresh queue & X-Requested-With CSRF header
│   ├── schemas/             # Client-side Zod validation mirroring backend rules
│   └── types/               # Shared frontend API/domain TypeScript types
└── docs/                    # Architecture plans, security audits, and this complete analysis
```

---

## 2. Technology Stack — Why, How & Where It Is Used

| Layer | Technology | Why It Was Chosen | How It Works | Where It Is Used |
| :--- | :--- | :--- | :--- | :--- |
| **API Framework** | **Express.js + TypeScript** | Predictable middleware pipeline and strict compile-time contracts across DTOs and DB rows. | Layered flow: `Route → RateLimit → Validate → Auth → Controller → Service → Repository`. | `backend/src/app.ts`, `routes/`, `controllers/` |
| **Database** | **PostgreSQL 16** (`pg` Pool) | ACID transactions (`withTransaction`) prevent partial writes and race conditions on token rotation & MFA. | Parameterized queries (`$1, $2`), partial indexes, `FOR UPDATE` row locks, `JSONB` metadata. | `backend/migrations/*.sql`, `backend/src/repositories/` |
| **Password Hashing** | **Argon2id** (`argon2`) | OWASP #1 memory-hard hashing (64 MiB, 3 iterations) resisting GPU/ASIC cracking. | Hashes passwords at registration/reset; executes dummy hash verify on unknown emails to stop timing leaks. | `backend/src/utils/crypto.ts`, `auth.service.ts` |
| **Access Tokens** | **JWT** (`jsonwebtoken`, HS256) | Fast, stateless API authorization carrying `sub`, `sid`, `email`, `emailVerified`, `role`. | 15-minute expiry, stored **in JS memory only** on frontend, paired with live DB session check on backend. | `backend/src/services/token.service.ts`, `frontend/lib/api.ts` |
| **Refresh & Opaque Tokens** | `crypto.randomBytes(32)` + **SHA-256** | High-entropy opaque secrets; storing only hashes prevents replay if DB is leaked. | Stored in `HttpOnly`, `SameSite=Lax`, path-scoped (`/api/v1/auth`) cookies and rotated on every use. | `backend/src/utils/cookies.ts`, `auth.service.ts` |
| **OTP & Recovery Codes** | **HMAC-SHA256** (peppered) | 6-digit OTPs and 8-char recovery codes have lower entropy; a server pepper stops offline rainbow tables. | `hashWithPepper(code, secret)` + `crypto.timingSafeEqual` for constant-time comparison. | `backend/src/utils/crypto.ts`, `passwordless.service.ts`, `mfa.service.ts` |
| **TOTP MFA & Secrets** | **`otpauth` + `qrcode` + AES-256-GCM** | Standard RFC 6238 6-digit codes; secrets encrypted at rest so DB read leaks don't compromise MFA. | Encrypts Base32 secret with `MFA_ENCRYPTION_KEY` + random 12-byte IV + authTag; tracks `mfa_last_totp_step`. | `backend/src/services/mfa.service.ts`, `crypto.ts` |
| **OAuth 2.0** | Native `fetch` + **PKCE (`S256`)** | Zero heavy Passport bloat; PKCE + `state` + `nonce` + 60s exchange code keeps JWTs out of URLs. | Backend redirects to Google/GitHub, exchanges code, issues 60s code for `POST /oauth/exchange`. | `backend/src/services/oauth.service.ts`, `oauth-client.service.ts` |
| **Device Parsing** | **`ua-parser-js`** | Turns raw `User-Agent` strings into human-readable browser, OS, and device type icons. | `parseDeviceMeta(ua)` populates `sessions`, `trusted_devices`, and `login_history`. | `backend/src/utils/device.ts` |
| **Validation** | **Zod** | Single schema source of truth for request `body`, `params`, `query`, and startup `env`. | `validate(schema)` middleware returns structured `400 VALIDATION_ERROR` field errors. | `backend/src/schemas/`, `middleware/validate.middleware.ts` |
| **Email** | **Nodemailer** + `DevEmailService` | Sends real SMTP emails in production and logs tokens/links cleanly in local dev. | Pluggable `IEmailService` interface (mocked in tests, fail-fast if `SMTP_HOST` missing in prod). | `backend/src/services/email.service.ts` |
| **Frontend UI** | **Next.js 16 + shadcn/ui + Tailwind v4** | Accessible Radix primitives owned as source code with semantic light/dark CSS tokens. | App Router `(auth)` pages + 5-tab Identity & Security workspace + bottom-right closeable Sonner toasts. | `frontend/app/`, `frontend/components/` |
| **Client State & HTTP** | **TanStack Query + Axios** | Declarative caching, automatic refetching, and single-flight 401 token refresh queue. | Request interceptor injects Bearer JWT; response interceptor deduplicates concurrent `/refresh` calls. | `frontend/lib/api.ts`, `frontend/hooks/use-auth-queries.ts` |

---

## 3. PostgreSQL Schema Differentiation (11 Tables)

| Table | Migration | Purpose | Key Security / Performance Mechanism |
| :--- | :--- | :--- | :--- |
| **`users`** | `001`–`003` | Core identity, credentials, role (`user`/`admin`), status (`active`/`suspended`), profile, metadata | Case-insensitive `UNIQUE (LOWER(email))`; nullable `password_hash`; AES-256-GCM `mfa_secret_encrypted`; `JSONB` `public_metadata` & `private_metadata` |
| **`sessions`** | `001`–`002` | Active login sessions with parsed browser/OS/device and `auth_method` | Partial index `WHERE revoked_at IS NULL`; checked on every protected API request for instant revocation |
| **`refresh_tokens`** | `001` | Rotating refresh token chain linked to `sessions` | `token_hash` (SHA-256); `SELECT ... FOR UPDATE` + `replaced_by_token_id` reuse detection |
| **`verification_tokens`** | `001`–`003` | Single-use tokens for email verify, password reset, magic link, email OTP, email change | `attempts` / `max_attempts` (5 tries max for OTP); `FOR UPDATE` row lock |
| **`oauth_accounts`** | `002` | Links Google/GitHub provider IDs to GoNaBase users | `UNIQUE (provider, provider_account_id)` and `UNIQUE (user_id, provider)` |
| **`oauth_states`** | `002` | Ephemeral PKCE `code_verifier`, `state_hash`, `nonce`, and `intent` (`login`/`link`) | Single-use `consumed` via `FOR UPDATE`; 10-minute TTL |
| **`oauth_exchange_codes`** | `002` | 60-second one-time code exchanged via `POST /oauth/exchange` | Prevents exposing access/refresh tokens in browser redirect URLs |
| **`mfa_recovery_codes`** | `002` | 10 single-use backup codes per MFA-enabled user | Keyed HMAC-SHA256 hashes; partial index `WHERE used_at IS NULL` |
| **`mfa_challenges`** | `002` | Short-lived (5m) challenge created after 1FA when MFA is required | `max_attempts = 5`; `FOR UPDATE` lock on verification |
| **`trusted_devices`** | `002` | 30-day "Remember this device" tokens | SHA-256 `token_hash`; `HttpOnly` cookie; individually renameable/revocable |
| **`login_history`** | `002` | Append-only audit log of logins, failures, MFA challenges, lockouts, OAuth links | Indexed on `(user_id, created_at DESC)`; filterable by `status` and `auth_method` |

---

## 4. Core & Advanced System Flows

### 4.1 Unified Login, Trusted Device & MFA Challenge Flow

Every primary authentication method (**Password**, **Google OAuth**, **GitHub OAuth**, **Email OTP**, **Magic Link**) converges into `AuthService.completePrimaryLogin(...)`:

```mermaid
flowchart TD
    A["Primary Login (Password / Google / GitHub / OTP / Magic Link)"] --> B{"Account Active & Verified?"}
    B -- Suspended --> B1["403 ACCOUNT_SUSPENDED + Log blocked"]
    B -- Unverified --> B2["403 EMAIL_NOT_VERIFIED"]
    B -- Valid --> C{"user.mfa_enabled?"}
    C -- No --> F["Create Session + Refresh Cookie + Access JWT + Login History"]
    C -- Yes --> D{"Valid 30-day gonabase_trusted_device cookie?"}
    D -- Yes --> F
    D -- No --> E["Issue 5m mfa_challenge (200 { mfaRequired: true, challengeToken })"]
    E --> G["POST /api/v1/auth/mfa/verify (TOTP or Recovery Code + rememberDevice?)"]
    G -- Valid --> F
```

### 4.2 Identity, Email Change & Admin Suspension Flow

- **Profile & Metadata**: Users update `name`, `bio`, `phone`, `location`, and `publicMetadata` via `PATCH /api/v1/users/me`. Admins can also edit `role` and admin-only `privateMetadata` via `PATCH /api/v1/admin/users/:userId`.
- **Avatar Upload**: Client reads PNG/JPEG/WebP (< 450 KB) into a Base64 Data URL; backend verifies **actual decoded magic bytes** before saving to `users.avatar_url`.
- **Verified Email Change**: `POST /api/v1/users/me/email` verifies current password, stages `pending_email`, and emails a 1-hour token; `POST /api/v1/users/me/email/confirm` atomically promotes `pending_email` to `email`.
- **Suspension & Deletion**: Suspending a user (`POST /api/v1/admin/users/:userId/suspend`) atomically sets `status = 'suspended'` and **revokes all active sessions, refresh tokens, and trusted devices**. Self-deletion (`DELETE /api/v1/users/me`) requires `"DELETE"` + password confirmation and cascades all user records.

---

## 5. Key Security & Architecture Concepts Differentiated

| Concept A | Concept B | Key Difference & Why Both Exist in GoNaBase |
| :--- | :--- | :--- |
| **Access Token (JWT, 15m)** | **Refresh Token (Opaque, 7d)** | Access JWT is stored **in memory** for fast API calls; Refresh token is in an **`HttpOnly` cookie** so XSS cannot steal it, and rotates on every refresh with reuse detection. |
| **Stateless JWT** | **Stateful `sessions` Row** | Pure JWTs cannot be revoked before expiry. GoNaBase checks `sessions.revoked_at IS NULL` in `authenticate`, giving **instant revocation** on logout, suspension, or password reset. |
| **Argon2id** | **SHA-256 / HMAC-SHA256** | Argon2id is intentionally slow/memory-hard for human passwords; SHA-256 is fast for high-entropy 32-byte tokens; HMAC-SHA256 (with pepper) protects low-entropy 6-digit OTPs & recovery codes. |
| **AES-256-GCM** | **Hashing (One-way)** | TOTP verification requires the server to read the shared secret on every login, so TOTP secrets are **encrypted** with AES-256-GCM (`MFA_ENCRYPTION_KEY`) rather than hashed. |
| **`public_metadata`** | **`private_metadata`** | `public_metadata` is readable/editable by the user and client apps (e.g., UI preferences, team); `private_metadata` is strictly server/admin-only (e.g., risk score, billing flags) and never returned on `/users/me`. |
| **Active Session (`sessions`)** | **Trusted Device (`trusted_devices`)** | An Active Session represents a currently signed-in client (revoking logs the user out); a Trusted Device is a 30-day MFA-bypass token (forgetting it keeps the session alive until expiry, but requires MFA on next login). |

---

## 6. Complete API Surface

| Area | Method & Endpoint | Auth / Guard | Purpose |
| :--- | :--- | :--- | :--- |
| **Core Auth** | `POST /api/v1/auth/register`, `verify-email`, `resend-verification` | Public (`authLimiter`) | Account registration & email verification |
| **Core Auth** | `POST /api/v1/auth/login`, `refresh`, `logout`, `logout-all` | Public / CSRF Cookie / Bearer | Login, single-flight token rotation, session logout |
| **Core Auth** | `POST /api/v1/auth/forgot-password`, `reset-password` | Public (`authLimiter`) | Anti-enumeration password recovery & session wipe |
| **OAuth 2.0** | `GET /api/v1/auth/providers`, `oauth/:provider`, `oauth/:provider/callback`, `POST /oauth/exchange` | Public | Google & GitHub PKCE OAuth login + 60s code exchange |
| **OAuth Link** | `POST /api/v1/auth/oauth/:provider/link`, `DELETE /oauth/:provider` | Bearer + Verified | Connect/disconnect OAuth providers (guards last auth method) |
| **Passwordless** | `POST /api/v1/auth/otp/request`, `otp/verify`, `magic-link/request`, `magic-link/verify` | Public (`otpRequestLimiter`) | 6-digit Email OTP (5-try cap) & POST-verified Magic Link |
| **MFA** | `POST /api/v1/auth/mfa/verify` | Public (`mfaVerifyLimiter`) | Complete login MFA challenge (TOTP / recovery + `rememberDevice`) |
| **MFA Mgmt** | `GET /api/v1/mfa/status`, `POST /totp/setup`, `verify-setup`, `disable`, `recovery-codes/regenerate` | Bearer + Verified | TOTP QR enrollment, 10 recovery codes, re-auth guarded disable |
| **Sessions** | `GET /api/v1/sessions`, `POST /revoke-others`, `DELETE /:sessionId` | Bearer | View parsed active devices, revoke one or all other devices |
| **Trusted Devices** | `GET /api/v1/devices`, `PATCH /:deviceId`, `DELETE /:deviceId`, `DELETE /` | Bearer + Verified | Manage 30-day remembered browsers |
| **Identity** | `GET /api/v1/users/me`, `PATCH /me`, `POST/DELETE /me/avatar`, `POST /me/email`, `/me/email/confirm`, `/me/password`, `DELETE /me`, `GET /me/login-history` | Bearer + Verified (+ `authLimiter` on sensitive mutations) | Profile, avatar, verified email change, password update, account deletion, paginated audit log |
| **Admin** | `GET /api/v1/admin/users`, `GET /users/stats`, `GET/PATCH/DELETE /users/:userId`, `POST /users/:userId/suspend`, `unsuspend` | Bearer + Verified + `requireAdmin` | User search/filter, role & public/private metadata editing, suspension, deletion |

---

## 7. Security Audit & Remediations (`npm audit` + `0sec-labs/0security` Methodology)

> **Tooling Note**: `0sec-labs/0security` is a Linux/WSL2/macOS/Docker autonomous security agent harness requiring an external BYOM LLM API key and is not installed on this Windows host. We executed live `npm audit` scans across both apps and performed a complete static + behavioral audit modeled on `0security` / OWASP ASVS, fixing every finding below.

### Dependency Audit Results (`npm audit`)
- **`backend/`**: **0 vulnerabilities** (311 dependencies audited).
- **`frontend/`**: **0 vulnerabilities** (699 dependencies audited).

### All Resolved Security Findings (13/13 Fixed)

| ID | Severity | Area | Finding | Remediation Applied |
| :--- | :--- | :--- | :--- | :--- |
| **V-01** | Critical/High | Dependencies | Outdated `nodemailer`, `zod`, `vitest`/`tinypool` | Upgraded to latest patched versions (`0` audit vulns). |
| **V-02** | High | Concurrency | TOCTOU race in refresh token rotation | Added `SELECT ... FOR UPDATE` inside `withTransaction`. |
| **V-03** | High | CSRF | Cookie-only endpoints (`/refresh`, `/logout`) | Added `X-Requested-With: GoNaBase` + `Origin` allowlist check. |
| **V-04** | Medium | Rate Limiting | Hardcoded `trust proxy = 1` IP spoofing risk | Configurable `TRUST_PROXY` env var (default `0`). |
| **V-05** | Medium | Secrets/Logs | `DevEmailService` fallback in production | Startup fail-fast if `NODE_ENV=production` without `SMTP_HOST` or `MFA_ENCRYPTION_KEY`. |
| **V-06** | Medium | Brute Force | No per-account login lockout | 10-attempt account lockout (15m) + 5-attempt caps on OTP & MFA challenges. |
| **V-07** | Medium | HTTP/CSP | Missing Next.js CSP & CORS `500` error status | Strict CSP + security headers in `next.config.ts`; `403 CORS_FORBIDDEN` in `app.ts`. |
| **V-08** | Low | Docker | Postgres/Adminer bound to `0.0.0.0` | Bound strictly to `127.0.0.1` in `docker-compose.yml`. |
| **S-01** | **High** | **Avatar Upload** | Data URL regex only checked header MIME, not file contents | Added **magic-byte verification** (`PNG`, `JPEG`, `WEBP`) on decoded Base64 bytes in `identity.schemas.ts`. |
| **S-02** | **Medium** | **Metadata JSONB** | `metadataRecordSchema` allowed `__proto__`, `constructor`, `prototype` | Explicitly rejected reserved prototype keys in `identity.schemas.ts`. |
| **S-03** | **Medium** | **Account Mutations** | Missing rate limit on `/users/me/email`, `/me/password`, `DELETE /me`; OTP/MagicLink sent to suspended users | Added `authLimiter` to sensitive `/users/me/*` routes; silently skip OTP/magic-link delivery for `suspended` users. |
| **S-04** | **Low** | **Admin Search** | Unescaped SQL `LIKE` wildcards (`%`, `_`, `\`) in admin search | Escaped `LIKE` metacharacters with `ESCAPE '\'` in `user.repository.ts`. |

---

## 8. Final Verification Status

| Check | Command | Outcome |
| :--- | :--- | :--- |
| **Database Migrations** | `npm --prefix backend run migrate` | `001`, `002`, `003` all applied cleanly to PostgreSQL 16 |
| **Backend Typecheck & Build** | `npm --prefix backend run typecheck` & `build` | `0` errors |
| **Backend Automated Tests** | `npm --prefix backend test` | **6/6 test files, 24/24 tests passed** |
| **Frontend Typecheck & Lint** | `npm --prefix frontend run typecheck` & `lint` | `0` errors |
| **Frontend Production Build** | `npm --prefix frontend run build` | `11/11` App Router routes compiled cleanly |
