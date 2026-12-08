# 17. Known Issues & Recommendations

All items below were **directly observed in the source code** during the audit.

---

## Security Findings

| Severity | Finding | Location | Recommendation |
|---|---|---|---|
| **High / Intentional Trade-off** | **Email Enumeration on Auth Endpoints:** `login`, `forgotPassword`, `requestEmailOtp`, and `requestMagicLink` return `404 EMAIL_NOT_FOUND` (`"Email ID does not exist"`), allowing attackers to probe registered emails and bypassing dummy-hash timing equalization on `login` when `!user`. *(Note: This was explicitly requested by the project owner to redirect unknown emails to `/register`.)* | `backend/src/services/auth.service.ts`, `backend/src/services/passwordless.service.ts` | Be aware of the privacy trade-off; keep strict `authLimiter` / `otpRequestLimiter` active or add CAPTCHA/Turnstile in production. |
| **Medium** | **Postgres SSL `rejectUnauthorized: false`:** When SSL is enabled for non-local databases, server certificate verification is skipped. | `backend/src/config/database.ts:51` | Support an optional `DB_SSL_CA` / `DB_SSL_REJECT_UNAUTHORIZED` env var and default to `true` in production when a CA cert is available. |
| **Medium** | **Stateless SDK `verify-token`:** `sdkVerifyToken` verifies the JWT signature/expiry but does not check `sessionRepository.findActiveById(payload.sid)`, so revoked sessions remain valid on `/api/v1/sdk/v1/auth/verify-token` until JWT expiry (15m). | `backend/src/controllers/developer.controller.ts:358` | Check `sessionRepository.findActiveById(payload.sid)` inside `sdkVerifyToken`. |
| **Medium** | **In-Memory Account Lockout & Rate Limiting:** `AuthService.failedLogins` (`Map`) and `express-rate-limit` use process memory; state resets on restart and isn't shared across multiple server replicas. | `backend/src/services/auth.service.ts:78`, `backend/src/middleware/rate-limit.middleware.ts` | Back both with Redis (`rate-limit-redis` + Redis lockout keys) when scaling horizontally, and add periodic cleanup for `failedLogins`. |
| **Low** | **Google `id_token` Decoded Without Signature Check:** `exchangeGoogle` decodes the JWT payload via `Buffer.from(..., "base64url")` to check `nonce` and `aud` without verifying Google's JWKS signature (mitigated by fetching profile directly from Google's TLS `userinfo` endpoint). | `backend/src/services/oauth-client.service.ts:132-142` | Verify `id_token` against Google's JWKS or rely strictly on the `userinfo` response. |
| **Low** | **OTP Pepper Coupled to `JWT_ACCESS_SECRET`:** Rotating `JWT_ACCESS_SECRET` invalidates active 6-digit email OTPs. | `backend/src/services/passwordless.service.ts:42,78` | Introduce a dedicated `OTP_PEPPER_SECRET` (with fallback to `JWT_ACCESS_SECRET`). |
| **Low** | **Unbounded Redirects & Preflight When App Allowlists Empty:** If `app.redirect_urls.length === 0`, any `redirectUri` passes validation; `OPTIONS /api/v1/sdk/*` returns `origin: true` before key verification. | `backend/src/middleware/developer.middleware.ts:151`, `backend/src/app.ts:42-50` | Require at least one configured redirect URL in `production` app environments. |

---

## Incomplete Features & Codebase Gaps

1. **Webhooks & Per-App Auth Settings Unused:** `ApplicationSettings` (`webhookUrl`, `allowPasswordLogin`, `allowOAuth`, `requireMfa`, `accessTokenTtlSeconds`, etc. in `backend/src/types/auth.types.ts`) is persisted in `applications.settings` and editable in the Developer Console, **but no webhook dispatcher or per-app auth enforcement exists yet**.
2. **Unused API Key Scopes:** `ALL_API_KEY_SCOPES` defines 7 scopes (`auth:read`, `auth:write`, `users:read`, `users:write`, `sessions:read`, `sessions:revoke`, `analytics:read`), **but only `auth:read` and `users:read` are wired to SDK routes**.
3. **Orphaned Cloudinary Avatars on Account Deletion:** `UserService.deleteAccount` and `AdminService.deleteUser` delete the user row without calling `avatarStorage.deleteAvatar()`.
4. **SDK Routes Lack Zod Middleware:** `/api/v1/sdk/v1/*` routes perform manual body/param checks instead of using `validate(...)` middleware.
5. **Env & TypeScript Config Minor Gaps:**
   - `ORG_INVITATION_TTL_HOURS` is in `backend/src/config/env.ts` but missing from `backend/.env.example`.
   - `backend/tsconfig.json` excludes `tests/`, so `npm run typecheck` skips test files.
   - `backend/package.json` pairs `express@^4.21.2` with `@types/express@^5.0.0`.
   - `frontend/app/(auth)/register/page.tsx` and `reset-password/page.tsx` emit a React Compiler ESLint warning on `form.watch("password")`.
