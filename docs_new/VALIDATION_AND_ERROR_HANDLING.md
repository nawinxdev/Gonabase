# 14. Validation & Error Handling

GoNaBase validates data at **three boundaries**: environment startup, HTTP request entry, and frontend form submission.

---

## 1. Environment Startup Validation (`backend/src/config/env.ts`)

`loadEnv()` parses `process.env` with Zod (`envSchema`) before the server starts:
- Coerces numeric strings (`PORT`, `DB_POOL_MAX`, `TRUST_PROXY`, TTLs) and boolean strings (`COOKIE_SECURE`, `SMTP_SECURE`).
- Enforces minimum lengths (`JWT_ACCESS_SECRET` >= 32 chars, `MFA_ENCRYPTION_KEY` >= 32 chars).
- Fails fast in `NODE_ENV=production` if `"dev-only"` secrets remain or no email provider (`BREVO_API_KEY`, `RESEND_API_KEY`, `SMTP_HOST`) is configured.

---

## 2. Backend HTTP Request Validation (`backend/src/middleware/validate.middleware.ts`)

`validate(schema, target = "body" | "query" | "params")` runs `schema.safeParse(req[target])`:
- On failure, maps Zod issues into `FieldError[]` (`{ field: issue.path.join("."), message: issue.message }`) and passes `new ValidationError("Validation failed", fieldErrors)` to `next()`.
- On success, replaces `req[target]` (or `Object.assign` for `req.query`) with Zod's trimmed/lowercased/parsed output.

**Backend Zod Schema Files (`backend/src/schemas/`):**
- `auth.schemas.ts`: `registerSchema`, `loginSchema`, `verifyEmailSchema`, `resendVerificationSchema`, `forgotPasswordSchema`, `resetPasswordSchema` (enforces strong passwords: >= 10 chars, upper, lower, digit, symbol).
- `advanced-auth.schemas.ts`: `oauthProviderParamSchema`, `oauthExchangeSchema`, `requestOtpSchema`, `verifyOtpSchema`, `requestMagicLinkSchema`, `verifyMagicLinkSchema`, `totpVerifySetupSchema`, `mfaVerifyLoginSchema`, `mfaReauthSchema`, `renameDeviceSchema`, `loginHistoryQuerySchema`.
- `identity.schemas.ts`: `updateProfileSchema`, `uploadAvatarSchema` (checks MIME & magic bytes), `requestEmailChangeSchema`, `confirmEmailChangeSchema`, `updatePasswordSchema`, `deleteAccountSchema`, `adminListUsersQuerySchema`, `adminUpdateUserSchema`, `adminSuspendUserSchema`.
- `organization.schemas.ts` & `developer.schemas.ts`: Tenant, invitation, permission matrix, application, API key, and analytics query schemas.

---

## 3. Centralized Error Hierarchy & Formatter

**Error Classes (`backend/src/utils/errors.ts`):**
- `AppError(message, statusCode = 500, code = "INTERNAL_ERROR", isOperational = true)`
  - `ValidationError` (`400`, `VALIDATION_ERROR`, `errors: FieldError[]`)
  - `UnauthorizedError` (`401`, `UNAUTHORIZED`)
  - `ForbiddenError` (`403`, `FORBIDDEN`)
  - `NotFoundError` (`404`, `NOT_FOUND`)
  - `ConflictError` (`409`, `CONFLICT`)
  - `TooManyRequestsError` (`429`, `TOO_MANY_REQUESTS`)

**Global Error Middleware (`backend/src/middleware/error-handler.middleware.ts`):**
1. `ValidationError` -> `400` with `{ status: "error", code, message, errors }`.
2. Any other `AppError` -> `err.statusCode` with `{ status: "error", code: err.code, message: err.message }`.
3. `SyntaxError` (malformed JSON body) -> `400 INVALID_JSON`.
4. PostgreSQL unique violation (`code === "23505"`) -> `409 CONFLICT`.
5. Unexpected errors -> logged via `logger.error`; returns `500 INTERNAL_ERROR` (hiding internal `err.message` when `env.NODE_ENV === "production"`).

---

## 4. Frontend Validation & Toast Error Handling

- **Schemas (`frontend/schemas/auth.schemas.ts`):** Mirrors backend rules (`registerSchema`, `loginSchema`, `resetPasswordSchema`, `profileSchema`, etc.) via `react-hook-form` + `zodResolver`.
- **Error Normalization (`frontend/lib/api.ts`):** `normalizeAxiosError()` converts Axios responses into `ApiClientError(message, statusCode, code, errors)`.
- **UI Feedback:** Auth pages display field-level Zod/API errors under inputs (`<FieldError>`) and show API response messages exclusively via `toast.error(...)` / `toast.success(...)` (Sonner).
