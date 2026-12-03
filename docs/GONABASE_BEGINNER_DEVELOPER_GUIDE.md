# GoNaBase — Beginner's Complete Developer Guide & Codebase Walkthrough

Welcome to **GoNaBase**! If you are new to this codebase, this guide walks you through **everything** in plain, practical language: how the project is organized, why each technology is used, what every folder and file does, how data flows from a button click to PostgreSQL and back, and where to make changes when you build new features.

---

## 1. The Big Picture (How the 3 Parts Work Together)

GoNaBase is split into **three separate parts** inside one repository:

1. **Database (`docker-compose.yml`)**: Runs **PostgreSQL 16** (where all users, sessions, tokens, metadata, and audit logs live) and **Adminer** (a web UI at `http://localhost:8080` to view your database tables).
2. **Backend API (`backend/`, port `5000`)**: An **Express.js + TypeScript** server. It never renders HTML—it only receives JSON requests, enforces security rules, talks to PostgreSQL, sends emails, and returns JSON responses.
3. **Frontend App (`frontend/`, port `3000`)**: A **Next.js 16 (App Router) + React 19 + shadcn/ui** web app. It renders the login/signup screens and the Sidebar dashboard, and talks to the Backend API using **Axios** and **TanStack Query**.

```mermaid
flowchart LR
    User["You (Browser)"] -->|"Visits http://localhost:3000"| FE["Frontend (Next.js 16 + shadcn/ui)"]
    FE -->|"JSON API calls + HttpOnly Cookies\n(http://localhost:5000/api/v1/*)"| BE["Backend (Express + TypeScript)"]
    BE -->|"SQL Queries (pg Pool)"| DB[("PostgreSQL 16\n(11 Tables)")]
    BE -->|"SMTP or Dev Console Logs"| Mail["Email Service\n(Verification, OTP, Magic Link)"]
```

> **Why keep Backend and Frontend separate?**  
> Keeping `backend/` and `frontend/` independent means your Express API can later serve a mobile app, CLI tool, or another web app without rewriting authentication or user management.

---

## 2. Quick Start: Running & Developing Locally

| Task | Command (run from `n:\Projects\GoNa_Base`) | What It Does |
| :--- | :--- | :--- |
| **1. Start PostgreSQL** | `docker compose up -d postgres` | Starts local PostgreSQL 16 on `127.0.0.1:5432`. |
| **2. Apply DB Migrations** | `npm --prefix backend run migrate` | Runs SQL files in `backend/migrations/` (`001`, `002`, `003`) in order. |
| **3. Start Backend (Dev)** | `npm --prefix backend run dev` | Starts Express API on `http://localhost:5000` with auto-reload (`tsx watch`). |
| **4. Start Frontend (Dev)** | `npm --prefix frontend run dev` | Starts Next.js on `http://localhost:3000`. |
| **5. Promote an Admin** | `npm --prefix backend run promote-admin -- your@email.com` | Grants `role = 'admin'` so the **Administration → User Directory** page appears. |
| **6. Run Backend Tests** | `npm --prefix backend test` | Runs all 6 Vitest unit + Supertest integration test suites (24 tests). |
| **7. Typecheck & Build** | `npm --prefix backend run build` / `npm --prefix frontend run build` | Verifies TypeScript types and compiles production bundles. |

> **Tip for Local Emails (OTPs, Magic Links, Email Verification):**  
> When `SMTP_HOST` is blank in `backend/.env`, `DevEmailService` prints every verification link, 6-digit OTP code, magic link, and email-change token directly in the **backend terminal** via Pino logs!

---

## 3. Backend Architecture (`backend/`) — Layer by Layer

Every API request in `backend/` travels through a strict, predictable **7-layer pipeline**. Separating code into layers keeps files small, testable, and easy to understand:

```mermaid
flowchart LR
    Req["1. HTTP Request"] --> App["2. app.ts\n(Helmet, CORS, JSON, Cookies)"]
    App --> Route["3. routes/*.ts\n(URL + Rate Limit + Zod Validate + Auth)"]
    Route --> Ctrl["4. controllers/*.ts\n(Read req, call Service, send JSON)"]
    Ctrl --> Svc["5. services/*.ts\n(Business Rules & Transactions)"]
    Svc --> Repo["6. repositories/*.ts\n(SQL Queries to PostgreSQL)"]
    Repo --> DB[("PostgreSQL")]
```

### Why Each Layer Exists
- **Routes (`src/routes/`)**: Maps URLs (like `POST /api/v1/auth/login`) to middleware and a controller method.
- **Middleware (`src/middleware/`)**: Security checkpoints that run *before* your controller (rate limiting, Zod input validation, JWT + live session verification, CSRF header checks, admin role checks).
- **Controllers (`src/controllers/`)**: Thin translators—they extract `req.body`, `req.params`, `req.cookies`, and `req.auth`, call a Service, set cookies if needed, and return `ApiResponse.success(...)`.
- **Services (`src/services/`)**: Where the **real business logic** lives (e.g., "hash password with Argon2id, check if user is suspended, check if MFA is required, create a session, and log login history").
- **Repositories (`src/repositories/`)**: The **only** layer that writes SQL (`SELECT`, `INSERT`, `UPDATE`, `DELETE`). Because services talk to TypeScript interfaces (`IUserRepository`, etc.), tests can swap PostgreSQL for fast in-memory maps (`tests/helpers/in-memory-stores.ts`).

### Complete Backend File Map

| Folder / File | What It Does | Why It Exists |
| :--- | :--- | :--- |
| `src/server.ts` | Boots Express on `PORT` (`5000`) and handles graceful shutdown. | Keeps server startup separate from `createApp()` so Supertest tests can run without binding fixed ports. |
| `src/app.ts` | Configures `helmet`, `cors`, `compression`, `cookieParser`, `express.json`, `apiLimiter`, `/health`, `/api/v1`, and `errorHandler`. | Central HTTP security & middleware pipeline. |
| `src/di-container.ts` | **Dependency Injection container**—wires `db` → Repositories → Services → Controllers → Middleware. | Lets production use PostgreSQL while integration tests inject in-memory repositories. |
| `src/config/env.ts` | Validates all `.env` variables with Zod at startup (fails fast if production secrets are missing). | Prevents runtime crashes from missing or malformed `.env` values. |
| `src/config/database.ts` | Manages the `pg.Pool` and provides `withTransaction(fn)` (`BEGIN`/`COMMIT`/`ROLLBACK`). | Ensures multi-table writes succeed or fail together atomically. |
| `src/db/migrate.ts` | Tracks applied `.sql` files in `schema_migrations` and runs new ones inside transactions. | Reproducible database setup across machines. |
| `src/db/promote-admin.ts` | CLI script to set `role = 'admin'` for an email address. | Safe way to bootstrap your first admin user locally. |
| `src/middleware/auth.middleware.ts` | `createAuthMiddleware` (verifies JWT **and** checks `sessions.revoked_at IS NULL`), `requireVerifiedEmail`, `createRequireAdminMiddleware`. | Gives **instant revocation** when a user logs out, is suspended, or resets their password. |
| `src/middleware/csrf.middleware.ts` | Requires `X-Requested-With: GoNaBase` and checks `Origin` on `/refresh` and `/logout`. | Stops cross-site form submissions from abusing `HttpOnly` cookies. |
| `src/middleware/rate-limit.middleware.ts` | `apiLimiter`, `authLimiter`, `refreshLimiter`, `otpRequestLimiter`, `mfaVerifyLimiter`. | Blocks brute-force guessing and OTP spam. |
| `src/middleware/validate.middleware.ts` | Runs Zod schemas on `req.body`, `req.query`, `req.params`. | Rejects invalid inputs with clean `400 VALIDATION_ERROR` field messages before business logic runs. |
| `src/middleware/error-handler.middleware.ts` | Converts `AppError` subclasses (`400`, `401`, `403`, `404`, `409`, `429`) and Postgres `23505` errors into uniform JSON. | Prevents leaking internal stack traces to clients. |
| `src/schemas/*.ts` | `auth.schemas.ts`, `advanced-auth.schemas.ts`, `identity.schemas.ts`. | Strict Zod rules (password complexity, 6-digit OTPs, PNG/JPEG/WebP magic-byte check, prototype-key blocklist). |
| `src/utils/crypto.ts` | Argon2id password hashing, SHA-256 opaque tokens, HMAC-SHA256 for OTP/recovery codes, AES-256-GCM for TOTP secrets, PKCE `S256`. | Centralizes all cryptography using Node's built-in `node:crypto` and `argon2`. |
| `src/utils/device.ts` | Uses `ua-parser-js` to turn `User-Agent` into `{ deviceName, browser, os, deviceType }`. | Powers readable device names in Active Devices and Login History. |
| `src/utils/cookies.ts` | Helpers to set/clear `gonabase_refresh_token` and `gonabase_trusted_device` `HttpOnly` cookies. | Keeps cookie security flags (`httpOnly`, `sameSite: "lax"`, `path: "/api/v1/auth"`) consistent. |

---

## 4. PostgreSQL Database Tables (`backend/migrations/`)

GoNaBase uses **3 SQL migrations** (`001_init_auth.sql`, `002_advanced_auth.sql`, `003_identity_management.sql`) creating **11 tables**:

| Table | What It Stores | Important Details for Beginners |
| :--- | :--- | :--- |
| **`users`** | Core account: `email`, `name`, `password_hash`, `role`, `status`, `avatar_url`, `bio`, `phone`, `location`, `pending_email`, `public_metadata`, `private_metadata`, `mfa_enabled`, `mfa_secret_encrypted`, `mfa_last_totp_step`. | `password_hash` is **nullable** because Google/GitHub OAuth users may not have a password. `UNIQUE (LOWER(email))` prevents `User@x.com` and `user@x.com` duplicates. |
| **`sessions`** | Every active login (`user_id`, `ip_address`, `user_agent`, `auth_method`, `device_name`, `browser`, `os`, `device_type`, `trusted_device_id`, `expires_at`, `revoked_at`). | Checked on every protected API call. Setting `revoked_at = NOW()` kicks the user out immediately. |
| **`refresh_tokens`** | SHA-256 hashes of refresh cookies (`session_id`, `token_hash`, `replaced_by_token_id`, `revoked_at`). | Supports **rotation** and **reuse detection**: if an old rotated token is used again, the whole session is revoked! |
| **`verification_tokens`** | Single-use hashed tokens for `email_verification`, `password_reset`, `magic_link`, `email_otp`, and `email_change`. | Tracks `attempts` vs `max_attempts` (5 tries for Email OTP). |
| **`oauth_accounts`** | Links `(provider, provider_account_id)` from Google or GitHub to a GoNaBase `user_id`. | Allows one user to have both Google and GitHub linked. |
| **`oauth_states`** | Short-lived (10m) PKCE `code_verifier`, `state_hash`, `nonce`, and `intent` (`login` or `link`). | Prevents OAuth CSRF and authorization code interception. |
| **`oauth_exchange_codes`** | 60-second one-time code returned in the redirect URL to `/oauth/callback`. | Exchanged via `POST /oauth/exchange` so JWTs never appear in browser history/URLs. |
| **`mfa_recovery_codes`** | 10 single-use HMAC-SHA256 hashed backup codes per MFA user. | Lets users recover access if they lose their authenticator phone. |
| **`mfa_challenges`** | 5-minute challenge created after password/OAuth/OTP/magic-link when MFA is enabled. | Holds `auth_method` and `attempts` until TOTP or recovery code succeeds. |
| **`trusted_devices`** | 30-day "Remember this device" tokens (`token_hash`, `device_name`, `browser`, `os`, `expires_at`, `revoked_at`). | Lets a remembered browser skip MFA for 30 days. |
| **`login_history`** | Append-only audit log (`event_type`, `auth_method`, `status`, `failure_reason`, `ip_address`, `browser`, `os`, `created_at`). | Gives users full visibility into sign-ins and failed attempts. |

---

## 5. Frontend Architecture (`frontend/`)

The frontend is built with **Next.js 16 App Router**, **Tailwind CSS v4**, **shadcn/ui** (`radix-nova` style), **React Hook Form + Zod**, **TanStack Query**, and **Axios**.

### How Authentication State Works on the Frontend
1. **Access Token in Memory Only**: `frontend/lib/api.ts` stores the 15-minute `accessToken` in a JavaScript module variable—**never** in `localStorage` or `sessionStorage` (protecting against XSS).
2. **Silent Restore on Page Refresh**: When you reload the browser, `AuthProvider` (`frontend/context/auth-context.tsx`) calls `POST /api/v1/auth/refresh` (which automatically sends the `HttpOnly` refresh cookie) and then `GET /api/v1/users/me` to restore your session.
3. **Single-Flight 401 Refresh Queue**: If 3 API calls fire at the same time and your 15-minute access token just expired, Axios's response interceptor pauses all 3, runs **one** `/refresh` request, updates the token, and retries all 3 transparently!

### Frontend Routes & Components Map

| Route / File | Access | What It Renders |
| :--- | :--- | :--- |
| `/login` (`app/(auth)/login/page.tsx`) | Public only | Google & GitHub buttons (`OAuthButtons`) + `Tabs` for **Password**, **Email OTP**, and **Magic link**, plus inline `MfaChallengeCard` when MFA is required. |
| `/register` (`app/(auth)/register/page.tsx`) | Public only | Google & GitHub sign-up buttons + Email registration form with live 5-rule password checklist. |
| `/oauth/callback` (`app/(auth)/oauth/callback/page.tsx`) | Public / Link | Exchanges 60s `?code=` via `POST /oauth/exchange` (or handles `?linked=` / `?error=`) and shows `MfaChallengeCard` if needed. |
| `/magic-link` (`app/(auth)/magic-link/page.tsx`) | Public only | Verifies magic link token via `POST /magic-link/verify` (button click prevents email scanners from consuming tokens). |
| `/verify-email`, `/forgot-password`, `/reset-password` | Public only | Email verification and password recovery flows. |
| `/` (`app/page.tsx`) | Protected | Clean **Empty** welcome workspace inside `WorkspaceShell` with quick links to Profile & Security. |
| `/profile` (`app/profile/page.tsx`) | Protected | `AccountTab`: Avatar upload/remove, Name/Bio/Phone/Location, Public Metadata key-value editor, Email change flow, Linked OAuth & Password, Delete Account. |
| `/security` (`app/security/page.tsx`) | Protected | `SecurityMfaTab`: TOTP QR enrollment, 10 Backup Recovery Codes (copy/download `.txt`/regenerate), Disable MFA, and 30-day Trusted Devices. |
| `/devices` (`app/devices/page.tsx`) | Protected | `DevicesTab`: Active sessions with parsed Browser/OS icons, auth method & trusted badges, "Sign out other devices", and "Sign out all". |
| `/history` (`app/history/page.tsx`) | Protected | `LoginHistoryTab`: Filterable (`All` / `Success` / `Failed` / `Blocked`) paginated audit table. |
| `/admin/users` (`app/admin/users/page.tsx`) | Protected + Admin | `AdminUsersTab`: KPI stats, search + 4 filters (Role, Status, Verified, MFA), User Inspector dialog (Role, Public & Private Metadata, Suspend/Reactivate, Delete). |

### Workspace Navigation Shell (`components/dashboard/workspace-shell.tsx`)
- **Collapsible Sidebar (`Sidebar`)**:
  - **Home** (`/`)
  - **Identity & Security** group: `Profile` (`/profile`), `Security & MFA` (`/security`), `Active Devices` (`/devices`), `Login History` (`/history`).
  - **Administration** group (admins only): `User Directory` (`/admin/users`).
  - **Sidebar Footer**: Compact avatar + name/email link to `/profile`.
- **Top Navbar**: `SidebarTrigger`, dynamic `Breadcrumb`, Admin/Verified badges, `ThemeToggle` (light/dark), and `Sign out` button.
- **Notifications (`components/providers/app-providers.tsx`)**: Sonner `<Toaster richColors closeButton position="bottom-right" />` shows dismissible toasts in the bottom-right corner.

---

## 6. How Key Features Work Step-by-Step

### A. TOTP Two-Factor Authentication & Trusted Devices
1. User clicks **Enable TOTP MFA** on `/security` → `POST /api/v1/mfa/totp/setup`.
2. Backend generates a random Base32 secret, encrypts it with **AES-256-GCM** (`MFA_ENCRYPTION_KEY`), saves it to `users.mfa_secret_encrypted` (`mfa_enabled` is still `false`), and returns a QR code Data URL.
3. User scans the QR code and enters the 6-digit code → `POST /api/v1/mfa/totp/verify-setup`.
4. Backend verifies the code, sets `mfa_enabled = true`, saves `mfa_last_totp_step` (so the same code cannot be replayed in the same 30-second window), generates **10 recovery codes**, stores their HMAC-SHA256 hashes in `mfa_recovery_codes`, and shows the plaintext codes **once** to the user.
5. On future logins (Password, Google, GitHub, Email OTP, or Magic Link), if no valid `gonabase_trusted_device` cookie is present, backend returns `{ mfaRequired: true, challengeToken }` instead of logging the user in. If the user checks **"Remember this device for 30 days"** during MFA verification, backend sets the `gonabase_trusted_device` `HttpOnly` cookie so that browser skips MFA for 30 days.

### B. Public Metadata vs. Private Metadata
- **Public Metadata (`users.public_metadata`)**: Editable by the user on `/profile` and by admins on `/admin/users`. Returned on `GET /api/v1/users/me` so frontend components can read it (e.g., `team: "platform"`, `onboardingComplete: true`).
- **Private Metadata (`users.private_metadata`)**: Editable and readable **only** by admins via `/api/v1/admin/users/:userId`. It is **never** included in `/api/v1/users/me` responses, making it safe for internal notes, billing flags, or risk scores.

### C. Account Suspension & Instant Revocation
- When an admin suspends a user on `/admin/users` (`POST /api/v1/admin/users/:userId/suspend`), backend runs a PostgreSQL transaction that:
  1. Sets `users.status = 'suspended'` and records `suspended_reason`.
  2. Revokes **all** active `sessions`, `refresh_tokens`, and `trusted_devices` for that user.
- Because `authenticate` middleware checks `sessions.revoked_at IS NULL` on every request, even an already-issued 15-minute access JWT stops working immediately!

---

## 7. Quick Reference: "Where Do I Edit X?"

| If You Want To... | Edit These Files |
| :--- | :--- |
| Add a new column to `users` | Create `backend/migrations/004_*.sql` → update `backend/src/types/auth.types.ts` → `backend/src/repositories/user.repository.ts` → `backend/tests/helpers/in-memory-stores.ts` |
| Add a new API endpoint | `backend/src/schemas/` (Zod) → `services/` → `controllers/` → `routes/` → `di-container.ts` |
| Change password strength rules | `backend/src/schemas/auth.schemas.ts` AND `frontend/schemas/auth.schemas.ts` |
| Add a new page in the Sidebar | Create `frontend/app/<route>/page.tsx` wrapped in `<WorkspaceShell>` → add nav item in `frontend/components/dashboard/workspace-shell.tsx` |
| Change toast position or style | `frontend/components/providers/app-providers.tsx` & `frontend/components/ui/sonner.tsx` |
| Change light/dark color palette | `frontend/app/globals.css` (`:root` and `.dark` CSS tokens) |
