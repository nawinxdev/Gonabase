# 9. API Documentation

Base URL (local): `http://localhost:5000`
All JSON endpoints use the `ApiResponse` envelope (`backend/src/utils/response.ts`):
- **Success:** `{ "status": "success", "message"?: "...", "data": ... }`
- **Error:** `{ "status": "error", "code": "...", "message": "...", "errors"?: [{ "field": "...", "message": "..." }] }`

---

## Health

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Checks database connectivity (`SELECT 1`), returning `200` (`ok`) or `503` (`degraded`). |

---

## Authentication (`/api/v1/auth`)

| Method | Path | Middleware / Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | `authLimiter`, `registerSchema` | Creates user (`201`), sends 24h email verification token. |
| `POST` | `/api/v1/auth/verify-email` | `authLimiter`, `verifyEmailSchema` | Marks `email_verified = true`. |
| `POST` | `/api/v1/auth/resend-verification` | `authLimiter`, `resendVerificationSchema` | Resends verification email if unverified. |
| `POST` | `/api/v1/auth/login` | `authLimiter`, `loginSchema` | Returns `404 EMAIL_NOT_FOUND` if email missing; else issues JWT + refresh cookie or `{ mfaRequired: true, challengeToken, methods }`. |
| `POST` | `/api/v1/auth/refresh` | `refreshLimiter`, `requireCsrfHeader` | Rotates refresh cookie and returns new `{ accessToken, sessionId }`. |
| `POST` | `/api/v1/auth/logout` | `requireCsrfHeader`, `optionalAuthenticate` | Revokes current session/refresh token and clears refresh cookie. |
| `POST` | `/api/v1/auth/logout-all` | `authenticate` | Revokes all active sessions for the user. |
| `POST` | `/api/v1/auth/forgot-password` | `authLimiter`, `forgotPasswordSchema` | Returns `404 EMAIL_NOT_FOUND` if email missing; else sends 1h reset link. |
| `POST` | `/api/v1/auth/reset-password` | `authLimiter`, `resetPasswordSchema` | Updates password and revokes all sessions, refresh tokens, and trusted devices. |
| `GET` | `/api/v1/auth/providers` | Public | Returns `{ providers: { google: boolean, github: boolean } }`. |
| `GET` | `/api/v1/auth/oauth/:provider` | `oauthProviderParamSchema` | `302` redirect to Google or GitHub with PKCE + state. |
| `GET` | `/api/v1/auth/oauth/:provider/callback` | `oauthProviderParamSchema` | Handles provider callback, issues 60s exchange code, redirects to `CLIENT_URL/oauth/callback`. |
| `POST` | `/api/v1/auth/oauth/exchange` | `authLimiter`, `oauthExchangeSchema` | Exchanges 60s code for `{ accessToken, sessionId, user }` or MFA challenge. |
| `POST` | `/api/v1/auth/oauth/:provider/link` | `authenticate`, `requireVerifiedEmail` | Returns `{ authorizationUrl }` to link provider to current account. |
| `DELETE` | `/api/v1/auth/oauth/:provider` | `authenticate`, `requireVerifiedEmail` | Unlinks provider (blocked if sole auth method). |
| `POST` | `/api/v1/auth/otp/request` | `otpRequestLimiter`, `requestOtpSchema` | Returns `404 EMAIL_NOT_FOUND` if email missing; else sends 6-digit OTP. |
| `POST` | `/api/v1/auth/otp/verify` | `mfaVerifyLimiter`, `verifyOtpSchema` | Verifies 6-digit OTP (max 5 attempts) and completes login / MFA challenge. |
| `POST` | `/api/v1/auth/magic-link/request` | `otpRequestLimiter`, `requestMagicLinkSchema` | Returns `404 EMAIL_NOT_FOUND` if email missing; else sends 15m magic link. |
| `POST` | `/api/v1/auth/magic-link/verify` | `authLimiter`, `verifyMagicLinkSchema` | Verifies magic link token and completes login / MFA challenge. |
| `POST` | `/api/v1/auth/mfa/verify` | `mfaVerifyLimiter`, `mfaVerifyLoginSchema` | Verifies TOTP or recovery code for `challengeToken`; optionally sets 30d trusted device cookie. |

---

## MFA (`/api/v1/mfa`) — *Requires `authenticate` + `requireVerifiedEmail`*

| Method | Path | Limiter / Schema | Description |
|---|---|---|---|
| `GET` | `/api/v1/mfa/status` | — | Returns `{ mfaEnabled, mfaEnabledAt, recoveryCodesRemaining }`. |
| `POST` | `/api/v1/mfa/totp/setup` | — | Generates TOTP secret (encrypted pending verification) + QR code data URL. |
| `POST` | `/api/v1/mfa/totp/verify-setup` | `mfaVerifyLimiter`, `totpVerifySetupSchema` | Enables MFA and returns 10 single-use recovery codes. |
| `POST` | `/api/v1/mfa/totp/disable` | `mfaVerifyLimiter`, `mfaReauthSchema` | Re-authenticates (password or TOTP) and disables MFA. |
| `POST` | `/api/v1/mfa/recovery-codes/regenerate` | `mfaVerifyLimiter`, `mfaReauthSchema` | Re-authenticates and replaces recovery codes. |

---

## Sessions (`/api/v1/sessions`) & Trusted Devices (`/api/v1/devices`)

- **Sessions** (`authenticate`):
  - `GET /api/v1/sessions` — List active sessions (`isCurrent` flag included).
  - `POST /api/v1/sessions/revoke-others` — Revoke all sessions except current.
  - `DELETE /api/v1/sessions/:sessionId` — Revoke specific session (`sessionIdParamSchema`).
- **Trusted Devices** (`authenticate`, `requireVerifiedEmail`):
  - `GET /api/v1/devices` — List trusted devices.
  - `PATCH /api/v1/devices/:deviceId` — Rename device (`renameDeviceSchema`).
  - `DELETE /api/v1/devices/:deviceId` — Revoke single trusted device.
  - `DELETE /api/v1/devices` — Revoke all trusted devices and clear cookie.

---

## Users (`/api/v1/users`) — *Requires `authenticate` + `requireVerifiedEmail`*

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/users/me` | Get current `PublicUser`. |
| `PATCH` | `/api/v1/users/me` | Update `name`, `bio`, `phone`, `location`, `publicMetadata`. |
| `POST` | `/api/v1/users/me/avatar` | Upload PNG/JPEG/WebP data URL (`uploadAvatarSchema`). |
| `DELETE` | `/api/v1/users/me/avatar` | Delete avatar from Cloudinary (if configured) and DB. |
| `POST` | `/api/v1/users/me/email` | Request email change (`authLimiter`, requires password if set). |
| `POST` | `/api/v1/users/me/email/confirm` | Confirm email change token (`authLimiter`). |
| `POST` | `/api/v1/users/me/password` | Change or set password (`authLimiter`). |
| `DELETE` | `/api/v1/users/me` | Self-delete account (`authLimiter`, requires password or `"DELETE"`). |
| `GET` | `/api/v1/users/me/login-history` | Paginated login history (`page`, `limit`, `status`). |

---

## Admin (`/api/v1/admin`) — *Requires `authenticate` + `requireVerifiedEmail` + `requireAdmin`*

- `GET /api/v1/admin/users/stats` — User counts (`total`, `active`, `suspended`, `admins`, `verified`).
- `GET /api/v1/admin/users` — Paginated user list (`search`, `role`, `status`, `page`, `limit`).
- `GET /api/v1/admin/users/:userId` — Fetch single `AdminUser` (includes `privateMetadata`).
- `PATCH /api/v1/admin/users/:userId` — Update `role`, `name`, `publicMetadata`, `privateMetadata`.
- `POST /api/v1/admin/users/:userId/suspend` / `unsuspend` — Suspend (with reason) or unsuspend user.
- `DELETE /api/v1/admin/users/:userId` — Delete user.

---

## Organizations (`/api/v1/organizations`) & Invitations (`/api/v1/invitations`)

- **Organizations** (`authenticate`, `requireVerifiedEmail`):
  - `POST /api/v1/organizations` (create), `GET /api/v1/organizations` (list mine)
  - `POST /api/v1/organizations/:orgId/switch` (switch active tenant & issue new JWT)
  - `GET` / `PATCH` / `DELETE /api/v1/organizations/:orgId` (`org:read`, `org:update`, `org:delete`)
  - `GET /members` (`org:members:read`), `PATCH /members/:memberId/role` (`org:roles:assign`), `DELETE /members/:memberId` (`org:members:remove`)
  - `POST /leave`, `POST /owner/transfer` (`org:owner:transfer`)
  - `GET` / `POST /invitations` (`org:members:invite`), `POST /invitations/:invitationId/resend`, `DELETE /invitations/:invitationId`
  - `GET /permissions` (`org:read`), `PUT /permissions` (`org:permissions:manage`)
  - `GET /activity` (`org:activity:read`)
- **Invitations**:
  - `POST /api/v1/invitations/preview` (`authLimiter`, public token preview)
  - `GET /api/v1/invitations/me`, `POST /api/v1/invitations/accept`, `POST /api/v1/invitations/reject` (`authenticate`, `requireVerifiedEmail`)

---

## Developer Platform (`/api/v1/developers`, `/api/v1/applications`, `/api/v1/sdk/v1`)

- **Developers:** `POST /api/v1/developers/register` (`authLimiter`), `POST /api/v1/developers/enroll` (`authenticate`, `requireVerifiedEmail`).
- **Applications** (`authenticate`, `requireVerifiedEmail`, `requireDeveloper`):
  - `POST` / `GET /api/v1/applications`, `GET` / `DELETE /api/v1/applications/:appId`
  - `PATCH /:appId/settings`, `PUT /:appId/domains`, `PUT /:appId/redirects`
  - `GET` / `POST /:appId/keys`, `POST /:appId/keys/:keyId/rotate`, `DELETE /:appId/keys/:keyId`
  - `GET /:appId/analytics?range=24h|7d|30d`, `GET /:appId/events`
- **SDK Gateway** (`createAppKeyMiddleware`, no user JWT required):
  - `GET /api/v1/sdk/v1/app-config` (`pk_*` or `sk_*`)
  - `POST /api/v1/sdk/v1/auth/validate-redirect` (`pk_*` or `sk_*`)
  - `POST /api/v1/sdk/v1/auth/verify-token` (`sk_*` + scope `auth:read`)
  - `GET /api/v1/sdk/v1/users/:userId` (`sk_*` + scope `users:read`)
