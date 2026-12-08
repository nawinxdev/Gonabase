# 2. Requirements & Features

This document separates **verified implemented features** from **partially implemented / placeholder features** found in the repository.

---

## Functional Requirements (Verified in Code)

### 1. Core Authentication & Session Management
- **Email/Password Registration & Verification:** Users register (`POST /api/v1/auth/register`), receive a single-use 24-hour verification token, and must verify their email (`POST /api/v1/auth/verify-email`) before signing in.
- **Password Login & Account Lockout:** Uses Argon2id password verification (`backend/src/utils/crypto.ts`). Tracks failed login attempts in memory (`AuthService.failedLogins` in `backend/src/services/auth.service.ts`) and temporarily locks after repeated failures.
- **Non-existent Email Handling:** As currently implemented in `AuthService` and `PasswordlessService`, entering an email not present in `users` returns `404 EMAIL_NOT_FOUND` (`"Email ID does not exist"`), and the frontend (`login/page.tsx`, `forgot-password/page.tsx`) redirects to `/register?email=...`.
- **Short-Lived JWT + Rotating Refresh Cookie:** Access tokens expire in `15m` (`JWT_ACCESS_EXPIRES_IN`); refresh tokens are stored as SHA-256 hashes in `refresh_tokens` and rotated on every `/api/v1/auth/refresh` call with reuse/replay detection.
- **Session Management:** Users can list active sessions (`GET /api/v1/sessions`), revoke a specific session (`DELETE /api/v1/sessions/:sessionId`), revoke all other sessions (`POST /api/v1/sessions/revoke-others`), or log out everywhere (`POST /api/v1/auth/logout-all`).
- **Password Reset:** `POST /api/v1/auth/forgot-password` sends a 1-hour opaque reset token; `POST /api/v1/auth/reset-password` updates the password hash and revokes all sessions, refresh tokens, and trusted devices.

### 2. Advanced Authentication
- **OAuth 2.0 with PKCE (Google & GitHub):** `OAuthService` (`backend/src/services/oauth.service.ts`) handles login, account auto-linking (only when `profile.emailVerified === true`), manual linking (`POST /api/v1/auth/oauth/:provider/link`), and unlinking (`DELETE /api/v1/auth/oauth/:provider`) with a guard preventing unlinking the user's sole authentication method.
- **Passwordless Authentication:**
  - **6-digit Email OTP:** 10-minute TTL, max 5 attempts (`PasswordlessService.requestEmailOtp` / `verifyEmailOtp`).
  - **Magic Links:** 15-minute single-use token (`PasswordlessService.requestMagicLink` / `verifyMagicLink`).
- **TOTP Multi-Factor Authentication (MFA):**
  - QR code + manual secret setup (`otpauth` + `qrcode`), AES-256-GCM encrypted secret storage, replay protection via `mfa_last_totp_step`, and 10 single-use recovery codes (`XXXX-XXXX`).
  - **30-Day Trusted Devices:** Users can mark a device as trusted during MFA verification (`rememberDevice: true`), setting an `HttpOnly` cookie and recording metadata in `trusted_devices`.
- **Login History Audit Log:** Paginated, status-filterable audit trail (`GET /api/v1/users/me/login-history`) capturing IP address, User-Agent, parsed browser/OS/device type, auth method, and failure reasons.

### 3. Identity & Admin Management
- **Profile & Avatar Management:** Update `name`, `bio`, `phone`, `location`, and `publicMetadata` (`PATCH /api/v1/users/me`). Upload PNG/JPEG/WebP avatars (`POST /api/v1/users/me/avatar`) to Cloudinary (if configured) or as base64 data URLs (<= 500 KB fallback).
- **Verified Email Change & Password Change:** Request email change (`POST /api/v1/users/me/email`) -> confirm via token (`POST /api/v1/users/me/email/confirm`).
- **Self-Service Account Deletion:** `DELETE /api/v1/users/me` requires password re-verification (or `DELETE` confirmation for passwordless accounts).
- **Global Admin Console:** Users with `role = 'admin'` (via `ADMIN_EMAILS` env or `npm run promote-admin`) can view platform stats, search/filter users, edit roles/metadata, suspend/unsuspend, and delete users (`/admin/users`).

### 4. Multi-Tenant Organizations & RBAC
- **Organizations:** Create organizations with unique slugs, switch active tenant (`POST /api/v1/organizations/:orgId/switch`, which issues a new org-scoped JWT), update, or delete organizations.
- **Membership & Ownership:** List members, change roles (`admin`, `member`, `viewer`), remove members, leave organization, and transfer ownership (`owner`).
- **Customizable Role Permissions:** 10 granular `OrgPermission` strings stored per-org in `organization_role_permissions` and editable via `PUT /api/v1/organizations/:orgId/permissions`.
- **Invitations & Activity Logs:** Send/resend/revoke email invitations, preview/accept/reject invitations (`/invitations/accept`), and inspect paginated organization activity logs (`/org/activity`).

### 5. Developer Platform & SDK Gateway
- **Developer Onboarding:** Dedicated registration (`POST /api/v1/developers/register`) or self-enrollment (`POST /api/v1/developers/enroll`) setting `is_developer = TRUE`.
- **Applications & API Keys:** Create apps (`development`, `staging`, `production`), configure allowed CORS domains and redirect URLs, and issue/rotate/revoke `pk_*` (publishable) and `sk_*` (secret) API keys.
- **SDK Endpoints (`/api/v1/sdk/v1/*`):** `GET /app-config`, `POST /auth/validate-redirect`, `POST /auth/verify-token`, and `GET /users/:userId`.
- **Analytics & Event Logs:** Usage metrics (`24h`, `7d`, `30d`) and paginated auth event logs per application.

---

## Non-Functional Requirements (Verified in Code)

| Requirement | Implementation |
|---|---|
| **Transport & Header Security** | `helmet()` on backend (`backend/src/app.ts`); CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` on frontend (`frontend/next.config.ts`) |
| **Brute-Force & Abuse Protection** | `express-rate-limit` tiered limiters (`apiLimiter`, `authLimiter`, `otpRequestLimiter`, `mfaVerifyLimiter`, `refreshLimiter`) in `backend/src/middleware/rate-limit.middleware.ts` |
| **CSRF Protection** | `requireCsrfHeader` (`X-Requested-With: GoNaBase` + `Origin` allowlist check) on `/refresh` and `/logout`, plus `SameSite` cookies |
| **Input Validation** | Zod schemas on both frontend (`frontend/schemas/auth.schemas.ts`) and backend (`backend/src/schemas/*.ts`) |
| **Observability** | Structured JSON logging via `pino` + `pino-pretty` in dev (`backend/src/utils/logger.ts`) and `requestLogger` middleware |
| **Accessibility & Motion** | `LoaderScreen` and `LandingVideoShowcase` check `prefers-reduced-motion`; `Toast` uses Sonner with ARIA support |

---

## Partially Implemented / Gap Summary

- **Application Webhooks & Per-App Auth Settings:** `ApplicationSettings` (`webhookUrl`, `allowPasswordLogin`, `allowOAuth`, `requireMfa`, etc.) is stored in `applications.settings`, **but no webhook dispatcher or per-app auth override is implemented** in backend auth routes.
- **API Key Scopes:** `ALL_API_KEY_SCOPES` defines 7 scopes, **but only `auth:read` and `users:read` are enforced** on `/api/v1/sdk/v1/*` routes.
- **Multi-Tab Token Refresh:** Handled on the frontend via `BroadcastChannel` + Web Locks (`navigator.locks`), while backend lockout (`failedLogins`) is single-process in-memory only.
