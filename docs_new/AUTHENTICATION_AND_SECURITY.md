# 10. Authentication & Security

This document explains how GoNaBase implements authentication, cryptographic protections, session security, and authorization.

---

## Authentication Flow Overview

```mermaid
sequenceDiagram
    autonumber
    participant U as User (Browser)
    participant API as Express Auth API
    participant DB as PostgreSQL

    U->>API: POST /api/v1/auth/login (email, password)
    API->>DB: findByEmail(email)
    alt Email not in DB
        API-->>U: 404 EMAIL_NOT_FOUND -> Redirect to /register
    else Valid user & Argon2id password verified
        API->>DB: Check trusted_device cookie vs trusted_devices
        alt MFA enabled & device not trusted
            API->>DB: Insert mfa_challenges (5m TTL, max 5 attempts)
            API-->>U: 200 { mfaRequired: true, challengeToken, methods }
            U->>API: POST /api/v1/auth/mfa/verify (code, rememberDevice)
        end
        API->>DB: Create session + hashed refresh_token (+ optional trusted_device)
        API-->>U: 200 { accessToken (15m JWT), sessionId, user } + HttpOnly refresh cookie
    end
```

---

## Cryptographic Primitives (`backend/src/utils/crypto.ts`)

| Use Case | Algorithm / Config | Details |
|---|---|---|
| **Password Hashing** | `Argon2id` | `memoryCost: 65536` (64 MiB), `timeCost: 3`, `parallelism: 1` |
| **Access Tokens** | `JWT (HS256)` | Signed with `JWT_ACCESS_SECRET`, `issuer: "gonabase"`, `audience: "gonabase-api"`, `15m` default TTL |
| **Opaque Tokens (Refresh, Reset, Verify, Magic Link, Invite)** | `crypto.randomBytes(32)` + `SHA-256` | Raw `base64url` token sent to client/email; only SHA-256 hex digest stored in PostgreSQL |
| **Email OTP** | `crypto.randomInt` + `HMAC/SHA-256` | 6-digit code hashed via `hashWithPepper(code, JWT_ACCESS_SECRET)`, compared via `crypto.timingSafeEqual` |
| **TOTP Secret Storage** | `AES-256-GCM` | `encryptSecret(secret, MFA_ENCRYPTION_KEY)` using SHA-256 derived 32-byte key, 12-byte random IV, 16-byte auth tag |
| **MFA Recovery Codes** | `HMAC-SHA256` | 10 `XXXX-XXXX` codes normalized and hashed with `MFA_ENCRYPTION_KEY` |
| **SDK Secret Keys** | `SHA-256` | `sk_{dev|stg|live}_<random>` displayed once at creation/rotation; only `key_hash` stored in `application_api_keys` |

---

## Session & Token Security

1. **Immediate Session Revocation (`backend/src/middleware/auth.middleware.ts`):**
   Every protected request verifies the JWT signature **and** checks `sessionRepository.findActiveById(payload.sid)`. Revoking a session in `/devices` or resetting a password immediately invalidates access tokens for that session.
2. **Refresh Token Rotation & Replay Detection (`backend/src/services/auth.service.ts`):**
   `AuthService.refresh()` locks the `refresh_tokens` row with `SELECT ... FOR UPDATE`. If a token with `revoked_at !== null` is presented (indicating theft/replay), GoNaBase immediately revokes **all** refresh tokens and the parent session (`REFRESH_TOKEN_REUSE`).
3. **CSRF Defense (`backend/src/middleware/csrf.middleware.ts`):**
   Cookie-based endpoints (`/api/v1/auth/refresh`, `/api/v1/auth/logout`) require `X-Requested-With: GoNaBase` and validate the `Origin` header against `env.ALLOWED_ORIGINS`, combined with `SameSite` cookie attributes (`lax` in dev, auto `none` in cross-origin prod).

---

## Multi-Factor Authentication & OAuth Security

- **TOTP Replay Prevention:** `users.mfa_last_totp_step` records the last accepted 30-second time step so the same 6-digit code cannot be reused within its validity window.
- **OAuth 2.0 PKCE (`backend/src/services/oauth.service.ts`):** Uses `S256` code challenge, opaque `state` stored hashed in `oauth_states` (10m TTL, single-use), `nonce` validation on Google ID tokens, verified-email requirement (`profile.emailVerified === true`) before auto-linking, and a 60-second single-use `exchange_code` so tokens never appear in browser URLs.

---

## Authorization & RBAC

- **Global Role (`users.role`):** `'user'` or `'admin'`. `requireAdmin` re-reads the user from PostgreSQL to verify active status and `role === 'admin'`.
- **Organization RBAC (`organization_members` + `organization_role_permissions`):**
  - `owner` always has all 10 `ALL_ORG_PERMISSIONS`.
  - `admin`, `member`, and `viewer` have customizable JSONB permission arrays per organization.
  - Switching organizations (`POST /api/v1/organizations/:orgId/switch`) updates `sessions.active_organization_id` and issues a fresh access JWT carrying `orgId` and `orgRole`.
- **Rate Limiting (`backend/src/middleware/rate-limit.middleware.ts`):**
  - `apiLimiter`: 200 req / 15m (prod), 1000 (dev)
  - `authLimiter`: 15 req / 15m (prod), 100 (dev)
  - `otpRequestLimiter`: 5 req / 15m (prod), 50 (dev)
  - `mfaVerifyLimiter`: 10 req / 15m (prod), 50 (dev)
  - `refreshLimiter`: 60 req / 15m (prod), 300 (dev)
