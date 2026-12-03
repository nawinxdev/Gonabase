# GoNaBase Advanced Authentication — Implementation Plan

## Goal Description

Extend the verified GoNaBase authentication foundation (`backend/` Express + TypeScript + PostgreSQL + Argon2id, `frontend/` Next.js 16 + shadcn/ui + TanStack Query) with 10 production-grade advanced authentication and security management capabilities:

- [ ] **Google OAuth login** (OAuth 2.0 + OIDC Authorization Code Flow with PKCE `S256`, `state`, and `nonce`)
- [ ] **GitHub OAuth login** (OAuth 2.0 Authorization Code Flow with PKCE `S256`, `state`, and verified primary email lookup)
- [ ] **Email OTP login** (6-digit CSPRNG one-time code delivered via existing `Nodemailer` / `DevEmailService`, 10m TTL, max 5 attempts)
- [ ] **Magic link authentication** (single-use 32-byte SHA-256 hashed link, 15m TTL, POST-verified to defeat email-scanner prefetching)
- [ ] **Multi-factor authentication (MFA)** (unified challenge flow enforced across Password, OAuth, Email OTP, and Magic Link)
- [ ] **TOTP authenticator support** (RFC 6238, AES-256-GCM encrypted secrets at rest, QR code enrollment, and TOTP step replay protection)
- [ ] **Backup recovery codes** (10 single-use `XXXX-XXXX` codes generated on MFA enrollment/regeneration, stored hashed, downloadable once)
- [ ] **Remember this device** (30-day `HttpOnly` trusted-device cookie backed by hashed tokens in `trusted_devices`)
- [ ] **Active device management** (parsed browser/OS/device metadata, auth method badges, individual & bulk other-device revocation)
- [ ] **Login history** (append-only security audit log recording successes, failures, MFA challenges, lockouts, and provider logins)

---

## User Review Required

> [!IMPORTANT]
> **Aligned Architectural Defaults (Confirmed)**
> 1. **OTP Delivery Channel**: Uses **Email OTP** via the existing `IEmailService` (`Nodemailer` / `DevEmailService`), keeping zero external SMS dependencies while structuring tokens cleanly if SMS is ever added later.
> 2. **OAuth Account Linking**: Automatically links Google/GitHub logins to an existing GoNaBase user **only when the provider confirms `email_verified === true`** (and allows manual link/unlink in Account Settings, while preventing unlinking the sole login method when `password_hash IS NULL`).
> 3. **Unified MFA Enforcement & 30-Day Trusted Devices**: When MFA is enabled, it is enforced across **all** primary authentication methods (Password, Google, GitHub, Email OTP, Magic Link) unless the client presents a valid `gonabase_trusted_device` cookie (30-day TTL).

> [!WARNING]
> **New Environment Variables & Production Fail-Fast Guards**
> - `MFA_ENCRYPTION_KEY`: 32-byte hex (64 hex chars) or base64 secret required in `production` to encrypt TOTP secrets with AES-256-GCM (a deterministic dev fallback will only be allowed when `NODE_ENV !== "production"`).
> - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (optional locally; attempting Google OAuth without them returns a clean `503 OAUTH_PROVIDER_UNCONFIGURED` error rather than crashing startup).
> - `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI` (same graceful per-provider enablement, exposed via `GET /api/v1/auth/providers` so the frontend only shows configured OAuth buttons).
> - `TRUSTED_DEVICE_TTL_DAYS` (default `30`), `OTP_TTL_MINUTES` (default `10`), `MAGIC_LINK_TTL_MINUTES` (default `15`), `MFA_CHALLENGE_TTL_MINUTES` (default `5`).

> [!NOTE]
> **Database Migration Impact (`002_advanced_auth.sql`)**
> `users.password_hash` will be altered to `DROP NOT NULL` so OAuth-only or passwordless-only users can register without a synthetic password. All password verification paths will explicitly guard against `user.password_hash === null` (still executing dummy Argon2id verification to preserve constant-time anti-enumeration).

---

## Architecture Overview

### End-to-End Unified Auth & MFA Flow

```mermaid
flowchart TD
    Start["Primary Auth Attempt<br/>(Password / Google / GitHub / Email OTP / Magic Link)"] --> Verify1FA{"Primary Factor Valid?"}
    Verify1FA -- No --> LogFail["Record login_history (failed)<br/>Update lockout if password/OTP"]
    LogFail --> Err["Return 401 / 403 / 429"]

    Verify1FA -- Yes --> CheckMFA{"user.mfa_enabled?"}
    CheckMFA -- No --> IssueSession["Create Session (with parsed UA) + Refresh Cookie + Access JWT"]
    CheckMFA -- Yes --> CheckTrusted{"Valid gonabase_trusted_device<br/>cookie for user?"}

    CheckTrusted -- Yes --> TouchDevice["Update trusted_devices.last_used_at"] --> IssueSession
    CheckTrusted -- No --> CreateChallenge["Create mfa_challenges row (5m TTL, max 5 tries)"]
    CreateChallenge --> ReturnChallenge["Return 200 { mfaRequired: true, challengeToken, methods }"]
    ReturnChallenge --> VerifyMFA["POST /api/v1/auth/mfa/verify<br/>(TOTP or Recovery Code + rememberDevice?)"]
    VerifyMFA -- Invalid --> LogMfaFail["Increment attempts; record login_history (mfa_failed)"]
    VerifyMFA -- Valid --> Remember{"rememberDevice === true?"}
    Remember -- Yes --> SetTrusted["Insert trusted_devices + Set HttpOnly Cookie (30d)"] --> IssueSession
    Remember -- No --> IssueSession
    IssueSession --> LogSuccess["Record login_history (success)"]
```

### OAuth 2.0 + PKCE Security Flow (No JWTs in URLs)

```mermaid
sequenceDiagram
    participant UI as Next.js (/login or /oauth/callback)
    participant API as Express Auth API
    participant IdP as Google / GitHub

    UI->>API: GET /api/v1/auth/oauth/:provider (optional ?intent=link)
    API->>API: Generate state, code_verifier (PKCE S256), nonce
    API->>DB: Insert oauth_states (10m TTL)
    API-->>UI: 302 Redirect to Google/GitHub Authorize URL
    UI->>IdP: User consents & authenticates
    IdP-->>API: GET /api/v1/auth/oauth/:provider/callback?code=...&state=...
    API->>DB: SELECT ... FOR UPDATE oauth_states (verify & consume)
    API->>IdP: POST token endpoint (code + code_verifier)
    API->>IdP: Verify ID token / fetch verified primary email
    API->>DB: Resolve/create user & oauth_accounts + create 60s oauth_exchange_code
    API-->>UI: 302 Redirect to CLIENT_URL/oauth/callback?code=<exchange_code>
    UI->>API: POST /api/v1/auth/oauth/exchange { code } (withCredentials: true)
    alt MFA Required (no trusted device)
        API-->>UI: 200 { mfaRequired: true, challengeToken, methods }
    else Ready
        API-->>UI: 200 { accessToken, sessionId, user } + Set-Cookie (refresh)
    end
```

---

## Proposed Changes

Changes are grouped by layer and ordered by dependency (Database Schema → Backend Core/Crypto/Config → Repositories → Services → Controllers/Routes/DI → Frontend Components/Pages → Tests/Docs).

---

### 1. Database Schema & Postgres Best Practices (`backend/migrations/`)

Applying `supabase-postgres-best-practices`: use `TIMESTAMPTZ`, `TEXT` with `CHECK` constraints, `INET`, `UUID` primary keys, explicit foreign-key indexes, and partial indexes on active/unconsumed rows.

#### [NEW] [002_advanced_auth.sql](file:///n:/Projects/GoNa_Base/backend/migrations/002_advanced_auth.sql)
- **`users` alterations**:
  - `ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;`
  - Add `mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE`, `mfa_secret_encrypted TEXT`, `mfa_enabled_at TIMESTAMPTZ`, `mfa_last_totp_step BIGINT`.
- **`sessions` alterations**:
  - Add `auth_method TEXT NOT NULL DEFAULT 'password' CHECK (auth_method IN ('password', 'google', 'github', 'otp', 'magic_link'))`, `device_name TEXT`, `browser TEXT`, `os TEXT`, `device_type TEXT`, `trusted_device_id UUID` (FK added after `trusted_devices`).
- **`verification_tokens` alterations**:
  - Update `token_type` `CHECK` constraint to allow `'email_verification'`, `'password_reset'`, `'magic_link'`, `'email_otp'`.
  - Add `attempts INTEGER NOT NULL DEFAULT 0` and `max_attempts INTEGER NOT NULL DEFAULT 5` (for OTP brute-force protection).
- **`oauth_accounts` (NEW)**:
  - `id UUID PK`, `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `provider TEXT NOT NULL CHECK (provider IN ('google', 'github'))`, `provider_account_id TEXT NOT NULL`, `provider_email TEXT`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
  - `UNIQUE (provider, provider_account_id)` and `UNIQUE (user_id, provider)`.
  - Index on `(user_id)`.
- **`oauth_states` (NEW)**:
  - `id UUID PK`, `provider TEXT NOT NULL CHECK (provider IN ('google', 'github'))`, `state_hash TEXT NOT NULL UNIQUE`, `code_verifier TEXT NOT NULL`, `nonce TEXT`, `intent TEXT NOT NULL DEFAULT 'login' CHECK (intent IN ('login', 'link'))`, `linking_user_id UUID REFERENCES users(id) ON DELETE CASCADE`, `expires_at TIMESTAMPTZ NOT NULL`, `used_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
- **`oauth_exchange_codes` (NEW)**:
  - Short-lived (60s) one-time code for `POST /api/v1/auth/oauth/exchange`: `id UUID PK`, `code_hash TEXT NOT NULL UNIQUE`, `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `provider TEXT NOT NULL CHECK (provider IN ('google', 'github'))`, `intent TEXT NOT NULL DEFAULT 'login'`, `expires_at TIMESTAMPTZ NOT NULL`, `used_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
- **`mfa_recovery_codes` (NEW)**:
  - `id UUID PK`, `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `code_hash TEXT NOT NULL`, `used_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
  - Partial index `CREATE INDEX mfa_recovery_codes_active_user_idx ON mfa_recovery_codes (user_id) WHERE used_at IS NULL;`.
- **`mfa_challenges` (NEW)**:
  - `id UUID PK`, `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `challenge_hash TEXT NOT NULL UNIQUE`, `auth_method TEXT NOT NULL CHECK (auth_method IN ('password', 'google', 'github', 'otp', 'magic_link'))`, `attempts INTEGER NOT NULL DEFAULT 0`, `max_attempts INTEGER NOT NULL DEFAULT 5`, `ip_address INET`, `user_agent TEXT`, `expires_at TIMESTAMPTZ NOT NULL`, `consumed_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
- **`trusted_devices` (NEW)**:
  - `id UUID PK`, `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `token_hash TEXT NOT NULL UNIQUE`, `device_name TEXT NOT NULL`, `browser TEXT`, `os TEXT`, `device_type TEXT`, `ip_address INET`, `last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `expires_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
  - Partial index `CREATE INDEX trusted_devices_active_user_idx ON trusted_devices (user_id, expires_at) WHERE revoked_at IS NULL;`.
- **`login_history` (NEW)**:
  - `id UUID PK`, `user_id UUID REFERENCES users(id) ON DELETE CASCADE`, `email_attempted TEXT`, `event_type TEXT NOT NULL CHECK (event_type IN ('login_success', 'login_failed', 'mfa_challenge', 'mfa_success', 'mfa_failed', 'mfa_recovery_used', 'account_locked', 'oauth_linked', 'oauth_unlinked'))`, `auth_method TEXT NOT NULL CHECK (auth_method IN ('password', 'google', 'github', 'otp', 'magic_link', 'totp', 'recovery_code'))`, `status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'blocked', 'mfa_required'))`, `failure_reason TEXT`, `ip_address INET`, `user_agent TEXT`, `browser TEXT`, `os TEXT`, `device_type TEXT`, `session_id UUID REFERENCES sessions(id) ON DELETE SET NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
  - Index `CREATE INDEX login_history_user_created_idx ON login_history (user_id, created_at DESC) WHERE user_id IS NOT NULL;`.

---

### 2. Backend Config, Dependencies & Utilities (`backend/`)

#### [MODIFY] [package.json](file:///n:/Projects/GoNa_Base/backend/package.json)
Add minimal, well-typed packages:
- `otpauth` (RFC 6238 TOTP generation/verification & `otpauth://` URI)
- `qrcode` + `@types/qrcode` (SVG / PNG DataURL QR code generation for authenticator apps)
- `ua-parser-js` + `@types/ua-parser-js` (User-Agent parsing into browser, OS, device type, and friendly device name)

#### [MODIFY] [env.ts](file:///n:/Projects/GoNa_Base/backend/src/config/env.ts) & [.env.example](file:///n:/Projects/GoNa_Base/backend/.env.example)
- Add OAuth provider config (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI`).
- Add MFA & passwordless TTLs and secrets:
  - `MFA_ENCRYPTION_KEY` (32+ chars / 64 hex chars; mandatory in `production`)
  - `TRUSTED_DEVICE_COOKIE_NAME` (default `gonabase_trusted_device`)
  - `TRUSTED_DEVICE_TTL_DAYS` (default `30`)
  - `OTP_TTL_MINUTES` (default `10`)
  - `MAGIC_LINK_TTL_MINUTES` (default `15`)
  - `MFA_CHALLENGE_TTL_MINUTES` (default `5`)

#### [MODIFY] [crypto.ts](file:///n:/Projects/GoNa_Base/backend/src/utils/crypto.ts)
- Add `encryptSecret(plaintext: string, keyMaterial: string): string` & `decryptSecret(ciphertext: string, keyMaterial: string): string` using **AES-256-GCM** (random 12-byte IV + authTag + SHA-256 derived 32-byte key).
- Add `generateNumericOtp(digits = 6): string` using `crypto.randomInt`.
- Add `generateRecoveryCodes(count = 10): string[]` generating unambiguous uppercase alphanumeric codes formatted `XXXX-XXXX` (excluding `0/O/1/I/L`), plus `normalizeRecoveryCode(code: string)` for forgiving format validation (`forgiving-formats` UX rule).
- Add `generatePkcePair(): { codeVerifier: string; codeChallenge: string }` (`S256`).
- Add `hashWithPepper(value: string, pepper: string): string` using HMAC-SHA256 for short 6-digit OTPs & recovery codes so offline rainbow tables cannot invert 6-digit codes.

#### [NEW] [device.ts](file:///n:/Projects/GoNa_Base/backend/src/utils/device.ts)
- `parseDeviceMeta(userAgent: string | null): ParsedDeviceMeta` returning `{ deviceName, browser, os, deviceType }` (e.g., `"Chrome 131 · Windows 11"`, `"desktop"`).

#### [MODIFY] [cookies.ts](file:///n:/Projects/GoNa_Base/backend/src/utils/cookies.ts)
- Add `setTrustedDeviceCookie(res, rawToken)` and `clearTrustedDeviceCookie(res)` (`httpOnly: true`, `secure` in prod, `sameSite: "lax"`, `path: "/api/v1/auth"`, `maxAge: 30 days`).

---

### 3. Backend Types, Schemas & Repositories (`backend/src/`)

#### [MODIFY] [auth.types.ts](file:///n:/Projects/GoNa_Base/backend/src/types/auth.types.ts)
- Extend `UserEntity` (`password_hash: string | null`, `mfa_enabled: boolean`, `mfa_secret_encrypted: string | null`, `mfa_enabled_at: Date | null`, `mfa_last_totp_step: number | null`).
- Extend `PublicUser` with `hasPassword: boolean`, `mfaEnabled: boolean`, `mfaEnabledAt: string | null`, and `linkedProviders: OAuthProvider[]` (loaded cleanly on `/users/me` or `/mfa/status`).
- Extend `SessionEntity` & `PublicSession` with `authMethod`, `deviceName`, `browser`, `os`, `deviceType`, `isTrustedDevice`.
- Add entities & public DTOs: `OAuthAccountEntity`, `OAuthStateEntity`, `OAuthExchangeCodeEntity`, `MfaRecoveryCodeEntity`, `MfaChallengeEntity`, `TrustedDeviceEntity`, `PublicTrustedDevice`, `LoginHistoryEntity`, `PublicLoginHistoryItem`, and union `LoginFlowResult`:
  ```ts
  export type LoginFlowResult =
    | { mfaRequired: false; accessToken: string; refreshToken: string; user: PublicUser; sessionId: string }
    | { mfaRequired: true; challengeToken: string; methods: ("totp" | "recovery_code")[] };
  ```

#### [MODIFY] [auth.schemas.ts](file:///n:/Projects/GoNa_Base/backend/src/schemas/auth.schemas.ts) & [NEW] [advanced-auth.schemas.ts](file:///n:/Projects/GoNa_Base/backend/src/schemas/advanced-auth.schemas.ts)
Zod schemas for:
- `oauthProviderParamSchema` (`google | github`), `oauthExchangeSchema` (`code`)
- `requestOtpSchema` (`email`), `verifyOtpSchema` (`email`, `code`: 6 digits normalized)
- `requestMagicLinkSchema` (`email`), `verifyMagicLinkSchema` (`token`)
- `totpVerifySetupSchema` (`code`: 6 digits), `mfaVerifyLoginSchema` (`challengeToken`, `code`, `method`: `"totp" | "recovery_code"`, `rememberDevice?: boolean`)
- `mfaReauthSchema` (`password?: string`, `code?: string`) for disabling MFA, regenerating recovery codes, or setting/changing password
- `renameDeviceSchema` (`deviceName`), `deviceIdParamSchema` (`deviceId` UUID)
- `loginHistoryQuerySchema` (`page`, `limit`, `status?`, `authMethod?`)

#### Repositories (PostgreSQL + `I*Repository` interfaces for unit/integration testability)
- [MODIFY] [user.repository.ts](file:///n:/Projects/GoNa_Base/backend/src/repositories/user.repository.ts): Support `passwordHash: string | null`, `setMfaSecret`, `enableMfa`, `disableMfa`, `updateLastTotpStep`.
- [MODIFY] [session.repository.ts](file:///n:/Projects/GoNa_Base/backend/src/repositories/session.repository.ts): Persist parsed device fields + `authMethod` + `trustedDeviceId`; add `revokeOtherSessions(userId, currentSessionId, tx)`.
- [MODIFY] [verification-token.repository.ts](file:///n:/Projects/GoNa_Base/backend/src/repositories/verification-token.repository.ts): Support `'magic_link' | 'email_otp'`, `findLatestActiveForUpdate` (inside `withTransaction`), `incrementAttempts`, `invalidateAllForUser`.
- [NEW] [oauth.repository.ts](file:///n:/Projects/GoNa_Base/backend/src/repositories/oauth.repository.ts): CRUD for `oauth_accounts`, `oauth_states` (`consumeStateForUpdate`), and `oauth_exchange_codes` (`consumeCodeForUpdate`).
- [NEW] [mfa.repository.ts](file:///n:/Projects/GoNa_Base/backend/src/repositories/mfa.repository.ts): CRUD for `mfa_challenges` (`findValidForUpdate`, `incrementAttempts`, `markConsumed`) and `mfa_recovery_codes` (`replaceAllForUser`, `findActiveByUserId`, `markUsed`, `countRemaining`).
- [NEW] [trusted-device.repository.ts](file:///n:/Projects/GoNa_Base/backend/src/repositories/trusted-device.repository.ts): Create, `findValidByTokenHash`, `listActiveByUserId`, `renameById`, `touchLastUsed`, `revokeById`, `revokeAllForUser`.
- [NEW] [login-history.repository.ts](file:///n:/Projects/GoNa_Base/backend/src/repositories/login-history.repository.ts): `record(entry)` and `findPaginatedByUserId(userId, filters)`.

---

### 4. Backend Services, Controllers & Routes (`backend/src/`)

#### [MODIFY] [email.service.ts](file:///n:/Projects/GoNa_Base/backend/src/services/email.service.ts)
Add `sendOtpEmail(email: string, code: string)` and `sendMagicLinkEmail(email: string, rawToken: string)` to `IEmailService`, `SmtpEmailService`, and `DevEmailService` (clean HTML + plain-text templates showing TTL and anti-phishing note).

#### [NEW] [oauth-client.service.ts](file:///n:/Projects/GoNa_Base/backend/src/services/oauth-client.service.ts) & [oauth.service.ts](file:///n:/Projects/GoNa_Base/backend/src/services/oauth.service.ts)
- `IOAuthProviderClient` wraps Google OAuth2/OIDC (`https://accounts.google.com/o/oauth2/v2/auth`, `https://oauth2.googleapis.com/token`, `https://openidconnect.googleapis.com/v1/userinfo` + ID token `nonce`/`aud`/`iss` validation) and GitHub OAuth2 (`https://github.com/login/oauth/authorize`, `https://github.com/login/oauth/access_token`, `https://api.github.com/user`, `https://api.github.com/user/emails`).
- `OAuthService`:
  - `getConfiguredProviders()`: returns `{ google: boolean, github: boolean }`.
  - `createAuthorizationUrl(provider, intent, linkingUserId?)`: creates PKCE + `state` + `nonce` in `oauth_states`.
  - `handleCallback(provider, code, state)`: consumes `oauth_states` atomically, exchanges code, verifies provider email is verified (`403 OAUTH_EMAIL_UNVERIFIED` otherwise):
    - If `intent === "link"`: verifies provider account isn't linked to a different user (`409 OAUTH_ALREADY_LINKED`), links to `linkingUserId`, logs `oauth_linked`.
    - If `intent === "login"`: finds by `(provider, providerAccountId)`, else finds existing user by `LOWER(email)` and auto-links, else creates new verified passwordless user (`email_verified = TRUE`, `password_hash = NULL`) + links `oauth_accounts` inside a transaction. Issues a 60s `oauth_exchange_code` and redirects to `${CLIENT_URL}/oauth/callback?code=...`.
  - `exchangeCode(code, trustedDeviceToken, meta)`: consumes exchange code and delegates to `AuthService.completePrimaryLogin(...)` (which handles Trusted Device check, MFA challenge issuance, Session creation, and Login History).
  - `unlinkProvider(userId, provider)`: forbids unlinking if `user.password_hash === null && remainingOAuthCount <= 1` (`400 LAST_AUTH_METHOD`).

#### [NEW] [passwordless.service.ts](file:///n:/Projects/GoNa_Base/backend/src/services/passwordless.service.ts)
- `requestEmailOtp(email)`: anti-enumeration `200 OK`; if user exists, invalidates previous `email_otp` tokens, stores HMAC-SHA256 hash of 6-digit OTP (10m TTL, max 5 attempts), sends email.
- `verifyEmailOtp(email, code, trustedDeviceToken, meta)`: runs inside `withTransaction` (`FOR UPDATE`); increments `attempts` on mismatch and invalidates after 5 failed tries; on match marks token used (and verifies email if previously unverified), logs login history, and delegates to `AuthService.completePrimaryLogin(...)`.
- `requestMagicLink(email)`: anti-enumeration `200 OK`; invalidates previous `magic_link` tokens, stores SHA-256 hash of 32-byte token (15m TTL), sends email pointing to `${CLIENT_URL}/magic-link?token=...`.
- `verifyMagicLink(rawToken, trustedDeviceToken, meta)`: `FOR UPDATE` lookup, single-use mark, verifies email if unverified, delegates to `AuthService.completePrimaryLogin(...)`.

#### [NEW] [mfa.service.ts](file:///n:/Projects/GoNa_Base/backend/src/services/mfa.service.ts)
- `getStatus(userId)`: returns `{ mfaEnabled, mfaEnabledAt, recoveryCodesRemaining }`.
- `initiateTotpSetup(userId)`: creates new `OTPAuth.TOTP` secret, encrypts with AES-256-GCM and stores `mfa_secret_encrypted` while keeping `mfa_enabled = FALSE`, returns `{ otpauthUrl, manualSecret, qrCodeDataUrl }`.
- `verifyAndEnableTotp(userId, code)`: decrypts secret, validates 6-digit TOTP (`window: 1`), atomically enables `mfa_enabled = TRUE`, records `mfa_last_totp_step`, generates 10 recovery codes, stores their HMAC-SHA256 hashes, returns plaintext recovery codes once.
- `verifyMfaChallenge(input, meta)`: `FOR UPDATE` on `mfa_challenges`, enforces max 5 attempts, validates TOTP (with `step > mfa_last_totp_step` replay guard!) or recovery code (single-use `markUsed`), optionally creates 30-day `trusted_devices` row, issues session + tokens + login history.
- `regenerateRecoveryCodes(userId, reauth)` & `disableMfa(userId, reauth)`: requires password or valid TOTP; disables MFA / revokes all trusted devices when disabling MFA.

#### [MODIFY] [auth.service.ts](file:///n:/Projects/GoNa_Base/backend/src/services/auth.service.ts), [session.service.ts](file:///n:/Projects/GoNa_Base/backend/src/services/session.service.ts), [user.service.ts](file:///n:/Projects/GoNa_Base/backend/src/services/user.service.ts)
- Extract shared `AuthService.completePrimaryLogin(user, authMethod, trustedDeviceToken, meta)` so Password, Google OAuth, GitHub OAuth, Email OTP, and Magic Link all share **one single audited code path** for Trusted Device check, MFA Challenge creation, Session + Device metadata persistence, Refresh Token creation, and Login History recording (zero duplicated logic!).
- Guard `login` against `user.password_hash === null` (execute dummy Argon2id verify + return `INVALID_CREDENTIALS` or hint if OAuth-only).
- On `resetPassword` and `setPassword`: revoke all `trusted_devices` as well as all `sessions` & `refresh_tokens`.
- Add `SessionService.terminateOtherSessions(userId, currentSessionId)` and `DeviceService` (`listTrustedDevices`, `renameTrustedDevice`, `revokeTrustedDevice`, `revokeAllTrustedDevices`).
- Add `LoginHistoryService.listForUser(userId, query)`.

#### [NEW] Controllers & Routes + Rate Limiters
- **Rate Limiters** (`rate-limit.middleware.ts`): Add dedicated `otpRequestLimiter` (5 req / 15m per IP+email), `otpVerifyLimiter` (10 req / 15m), `mfaVerifyLimiter` (10 req / 15m).
- **Auth Routes (`/api/v1/auth/*`)**:
  - `GET /providers` — public capability discovery (`{ google: boolean, github: boolean }`)
  - `GET /oauth/:provider` & `GET /oauth/:provider/callback` — OAuth start & callback
  - `POST /oauth/exchange` — exchange 60s code for session or MFA challenge
  - `POST /oauth/:provider/link` (authenticated) & `DELETE /oauth/:provider` (authenticated) — link/unlink OAuth provider
  - `POST /otp/request` & `POST /otp/verify` — Email OTP login
  - `POST /magic-link/request` & `POST /magic-link/verify` — Magic link login
  - `POST /mfa/verify` — Complete login MFA challenge (TOTP / recovery code + `rememberDevice`)
- **MFA Management Routes (`/api/v1/mfa/*`, authenticated + `requireVerifiedEmail`)**:
  - `GET /status`
  - `POST /totp/setup`
  - `POST /totp/verify-setup`
  - `POST /totp/disable`
  - `POST /recovery-codes/regenerate`
- **Session & Device Routes (`/api/v1/sessions/*` & `/api/v1/devices/*`, authenticated)**:
  - `POST /api/v1/sessions/revoke-others` — sign out all other active devices
  - `GET /api/v1/devices` — list 30-day trusted devices
  - `PATCH /api/v1/devices/:deviceId` — rename a trusted device
  - `DELETE /api/v1/devices/:deviceId` & `DELETE /api/v1/devices` — revoke one or all trusted devices
- **User Security Routes (`/api/v1/users/me/*`, authenticated + `requireVerifiedEmail`)**:
  - `GET /api/v1/users/me/login-history` — paginated & filterable login history
  - `POST /api/v1/users/me/password` — set password (for OAuth-only accounts) or change password

---

### 5. Frontend UI/UX & Component Architecture (`frontend/`)

Applying `frontend-design`, `ui-ux-pro-max`, `shadcn`, and `react-best-practices`:
- Preserve GoNaBase's Cobalt-Alabaster light/dark theme (`globals.css`), `Geist` + `Geist Mono` typography, and active-voice sentence-case copy.
- Strictly use shadcn primitives: `FieldGroup` + `Field` + `FieldError`, `InputGroup` + `InputGroupAddon`, `Button` + `Spinner` + `data-icon`, `Empty`, `Alert`, `Dialog` (with `DialogTitle`), `AlertDialog`, `Tabs`, `Table`, `Switch`, `Checkbox`, `InputOTP`, `ToggleGroup`.
- Maintain accessibility (`accessible-authentication`: never block paste on OTP/recovery fields; `allow-paste`, `focus-management`, `aria-live-errors`, 4.5:1 contrast, visible focus rings, `44px` touch targets).

#### Install Required shadcn Components
Run inside `frontend/`:
```powershell
npx shadcn@latest add input-otp checkbox dialog table switch toggle-group empty
```
*(Verify each added file in `frontend/components/ui/` per `shadcn` skill rules.)*

#### [MODIFY] [types/auth.ts](file:///n:/Projects/GoNa_Base/frontend/types/auth.ts), [schemas/auth.schemas.ts](file:///n:/Projects/GoNa_Base/frontend/schemas/auth.schemas.ts), [lib/api.ts](file:///n:/Projects/GoNa_Base/frontend/lib/api.ts), [hooks/use-auth-queries.ts](file:///n:/Projects/GoNa_Base/frontend/hooks/use-auth-queries.ts)
- Add TypeScript types for `LoginFlowResponse`, `OAuthProvider`, `MfaStatus`, `TotpSetupData`, `PublicTrustedDevice`, `PublicLoginHistoryItem`, and updated `PublicUser` / `PublicSession`.
- Add Zod schemas for Email OTP (`email`, 6-digit `code`), Magic Link (`email`), MFA Challenge (`code`, `method`, `rememberDevice`), TOTP enrollment, Rename Device, and Set/Change Password.
- Add `authApi` methods and TanStack Query hooks (`useProvidersQuery`, `useRequestOtpMutation`, `useVerifyOtpMutation`, `useRequestMagicLinkMutation`, `useVerifyMagicLinkMutation`, `useVerifyMfaMutation`, `useMfaStatusQuery`, `useTotpSetupMutation`, `useTotpVerifySetupMutation`, `useDisableMfaMutation`, `useRegenerateRecoveryCodesMutation`, `useDevicesQuery`, `useRenameDeviceMutation`, `useRevokeDeviceMutation`, `useRevokeAllDevicesMutation`, `useRevokeOtherSessionsMutation`, `useLoginHistoryQuery`, `useUnlinkOAuthMutation`).

#### [NEW] [components/auth/mfa-challenge-card.tsx](file:///n:/Projects/GoNa_Base/frontend/components/auth/mfa-challenge-card.tsx)
Reusable MFA verification view shared seamlessly by `/login`, `/oauth/callback`, and `/magic-link`:
- Uses shadcn `InputOTP` (6-digit `REGEXP_ONLY_DIGITS`, supports paste from password managers/authenticators) or switches cleanly to a Backup Recovery Code input (`XXXX-XXXX`).
- Includes "Remember this device for 30 days" `Checkbox` inside `Field orientation="horizontal"`.
- Provides "Back to sign in" escape button.

#### [NEW] [components/auth/oauth-buttons.tsx](file:///n:/Projects/GoNa_Base/frontend/components/auth/oauth-buttons.tsx)
- Clean **Continue with Google** & **Continue with GitHub** buttons with crisp SVG brand icons, hidden gracefully when `GET /api/v1/auth/providers` reports a provider unconfigured (or showing a clear disabled tooltip in dev).

#### [MODIFY] [app/(auth)/login/page.tsx](file:///n:/Projects/GoNa_Base/frontend/app/(auth)/login/page.tsx)
- Progressive disclosure layout inside existing `AuthShell`:
  - Top: OAuth buttons (Google & GitHub) + `Separator` ("or continue with email").
  - `ToggleGroup` (3 options: **Password** | **Email code** | **Magic link**) switching cleanly between:
    1. Classic Email + Password form (preserving existing `EMAIL_NOT_VERIFIED` alert & resend flow)
    2. Email OTP 2-step flow (request 6-digit code → enter via `InputOTP` with 60s resend cooldown)
    3. Magic Link flow (enter email → confirmation state with "Send another link")
  - Transitions smoothly to `MfaChallengeCard` whenever any method returns `{ mfaRequired: true, challengeToken }`.

#### [NEW] [app/(auth)/oauth/callback/page.tsx](file:///n:/Projects/GoNa_Base/frontend/app/(auth)/oauth/callback/page.tsx) & [app/(auth)/magic-link/page.tsx](file:///n:/Projects/GoNa_Base/frontend/app/(auth)/magic-link/page.tsx)
- `/oauth/callback`: Reads `?code=` or `?error=` or `?linked=provider`, calls `POST /api/v1/auth/oauth/exchange`, handles MFA challenge via `MfaChallengeCard`, or sets session and navigates to `/`.
- `/magic-link`: Reads `?token=`, provides explicit verification state (plus manual token input fallback for `DevEmailService`), calls `POST /api/v1/auth/magic-link/verify`, handles MFA challenge or completes sign-in.

#### [MODIFY] [app/page.tsx](file:///n:/Projects/GoNa_Base/frontend/app/page.tsx) & New Dashboard Tab Components (`frontend/components/dashboard/`)
Upgrade the Account & Security workspace with 4 clean `Tabs` (using `next/dynamic` or tab-enabled queries so inactive tabs don't over-fetch):
1. **Account** (`account-tab.tsx`): Profile summary, Connected Accounts card (link/unlink Google & GitHub), Set/Change Password dialog (essential for OAuth-only users), Token rotation tester.
2. **Security & MFA** (`security-mfa-tab.tsx`):
   - TOTP Authenticator card: Guided `Dialog` showing QR code (`<img>` from DataURL), copyable Base32 manual secret, and `InputOTP` verification step.
   - Recovery Codes `Dialog`: Displays 10 single-use codes in `Geist Mono` with Copy All & Download `.txt` actions; regenerate / disable MFA protected by re-authentication `Dialog`.
   - Trusted Devices card: Lists 30-day remembered devices with rename (`Dialog`) and "Forget device" / "Forget all devices" (`AlertDialog`).
3. **Active Devices** (`devices-tab.tsx`): Upgraded Sessions list showing parsed Device Type icon (`LaptopIcon` / `SmartphoneIcon` / `TabletIcon` / `MonitorIcon`), Browser + OS, Auth Method `Badge`, Trusted `Badge`, IP address, Last active, plus "Sign out other devices" & "Sign out all devices".
4. **Login History** (`login-history-tab.tsx`): Filterable (`ToggleGroup` or status filter: All / Success / Failed) `Table` showing event type, auth method badge, device & OS, IP address, failure reason (if any), and timestamp with Previous/Next pagination and `Empty` state.

---

## Verification Plan

### Automated Tests (Backend)
1. **Unit Tests (`backend/tests/unit/`)**:
   - `crypto.test.ts`: Verify AES-256-GCM encrypt/decrypt round-trip and tamper detection (modified authTag/ciphertext fails), PKCE `S256` challenge determinism, numeric OTP entropy/length, and recovery code generation/normalization.
   - `device.test.ts`: Verify `ua-parser-js` parsing for desktop Chrome/Windows, mobile Safari/iOS, and missing/bot User-Agents.
   - `schemas.test.ts`: Verify all new Zod schemas (OTP formatting, recovery codes, device rename, login history pagination bounds).
2. **Integration Tests (`backend/tests/integration/`)**:
   - Extend `in-memory-stores.ts` with `InMemoryOAuthRepository`, `InMemoryMfaRepository`, `InMemoryTrustedDeviceRepository`, `InMemoryLoginHistoryRepository`, and `MockOAuthProviderClient`.
   - Test full HTTP pipelines via Supertest:
     - **Google & GitHub OAuth**: state/PKCE validation, verified-email auto-linking, unverified-email rejection (`403`), exchange code single-use enforcement, linking/unlinking guards (cannot unlink sole auth method without password).
     - **Email OTP**: request anti-enumeration, 5-attempt invalidation lockout, successful verify + session issuance.
     - **Magic Link**: request anti-enumeration, single-use POST verification, expired token rejection.
     - **TOTP MFA + Recovery Codes**: QR/URI setup, invalid code rejection, enabling MFA + 10 recovery codes issued once, TOTP replay rejection in same 30s step, login MFA challenge across Password/OAuth/OTP/Magic Link, single-use recovery code consumption, re-auth guard on disable/regenerate.
     - **Remember This Device**: 30-day `gonabase_trusted_device` cookie bypasses MFA on subsequent logins; revoking trusted device re-enforces MFA.
     - **Active Device Management & Login History**: parsed device metadata on sessions, `revoke-others` preserves current session while revoking others, login history accurately logs success, failed password, MFA challenge, and recovery code usage.
   - Run:
     ```powershell
     npm --prefix backend test
     npm --prefix backend run typecheck
     npm --prefix backend run build
     ```

### Automated Checks (Frontend)
```powershell
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

### Live Database & Manual End-to-End Verification
1. Start Postgres (`docker compose up -d postgres`), apply `002_advanced_auth.sql` via `npm --prefix backend run migrate`, and start both servers (`npm --prefix backend run dev` on `:5000`, `npm --prefix frontend run dev` on `:3000`).
2. **Passwordless Flows**: Request Email OTP & Magic Link on `/login`, retrieve dev token/code from backend Pino logs, verify sign-in and inspect `Login History` table.
3. **MFA & Recovery Flow**: Enable TOTP in `Security & MFA` tab using an authenticator app (e.g., Google Authenticator / 1Password / Aegis), download recovery codes, sign out, sign back in with "Remember this device for 30 days" checked, verify subsequent sign-in skips MFA, then revoke the trusted device and test logging in with a single-use backup recovery code.
4. **OAuth Flow** (when `GOOGLE_CLIENT_ID`/`GITHUB_CLIENT_ID` are set in `.env`): Sign in with Google/GitHub, verify `Connected Accounts` in `Account` tab, and verify MFA challenge triggers if enabled.
5. **Active Devices**: Open a second browser/incognito window, sign in, inspect both parsed devices in `Active Devices`, and test "Sign out other devices".
