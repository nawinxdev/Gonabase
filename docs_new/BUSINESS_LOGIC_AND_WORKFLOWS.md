# 11. Business Logic & Workflows

This document traces the exact end-to-end execution of GoNaBase's core user workflows.

---

## Workflow 1: User Registration & Email Verification

1. **Frontend (`frontend/app/(auth)/register/page.tsx`):** User submits `name`, `email`, `password`, `confirmPassword`. Validated by `registerSchema` (`react-hook-form` + Zod). Calls `useRegisterMutation` -> `authApi.register()`.
2. **Backend (`POST /api/v1/auth/register`):**
   - `authLimiter` -> `validate(registerSchema)` -> `AuthController.register` -> `AuthService.register()`.
   - Checks `userRepository.findByEmail(normalizedEmail)`; throws `409 EMAIL_EXISTS` if found.
   - Hashes password with Argon2id (`hashPassword`), checks `env.ADMIN_EMAILS` for auto-admin role, generates opaque 24h `email_verification` token, inserts user + token inside `withTransaction()`.
   - Sends verification email via `IEmailService.sendVerificationEmail()`.
3. **Frontend Response:** Shows `toast.success(...)` and navigates to `/verify-email?email=...`.
4. **Verification:** User opens link (`/verify-email?token=...`) -> `VerifyEmailPage` auto-calls `POST /api/v1/auth/verify-email` -> `AuthService.verifyEmail()` hashes token, marks `used_at`, sets `email_verified = true`, and redirects to `/login`.

---

## Workflow 2: Password Login + MFA Challenge + Refresh Rotation

```mermaid
sequenceDiagram
    autonumber
    participant UI as LoginPage
    participant API as Axios (lib/api.ts)
    participant BE as AuthController / AuthService
    participant DB as PostgreSQL

    UI->>API: authApi.login({ email, password })
    API->>BE: POST /api/v1/auth/login
    BE->>DB: findByEmail(email)
    alt User not found
        BE-->>API: 404 EMAIL_NOT_FOUND
        API-->>UI: toast.error("Email ID does not exist") + router.push("/register?email=...")
    else Valid credentials & MFA enabled (no trusted cookie)
        BE->>DB: Insert mfa_challenges
        BE-->>API: 200 { mfaRequired: true, challengeToken, methods }
        UI-->>UI: Render MfaChallengeCard
        UI->>BE: POST /api/v1/auth/mfa/verify (challengeToken, code, rememberDevice)
        BE->>DB: Verify TOTP/recovery -> Create session + refresh_token (+ trusted_device)
        BE-->>API: 200 { accessToken, sessionId, user } + Set-Cookie
        API-->>UI: setSession(...) -> router.replace("/dashboard")
    end
```

---

## Workflow 3: Multi-Tenant Organization Creation & Tenant Switching

1. **Frontend (`components/organizations/create-org-dialog.tsx`):** User submits org `name` and `slug` -> `useCreateOrganizationMutation` -> `orgApi.createOrganization()`.
2. **Backend (`POST /api/v1/organizations`):**
   - `authenticate` -> `requireVerifiedEmail` -> `validate(createOrganizationSchema)` -> `OrganizationController.createOrganization` -> `OrganizationService.createOrganization()`.
   - Inside `withTransaction()`: checks slug uniqueness, inserts `organizations` row, inserts creator into `organization_members` with `role: 'owner'`, seeds default `organization_role_permissions` for `admin`/`member`/`viewer`, updates `sessions.active_organization_id`, and logs `organization.created` in `organization_activity_logs`.
   - Generates a **new access JWT** containing `orgId` and `orgRole: 'owner'`.
3. **Frontend Update:** `useCreateOrganizationMutation.onSuccess` calls `setAccessToken(res.data.accessToken)` and invalidates `["orgs"]` queries, immediately updating `OrgSwitcher` and `hasPermission(...)`.

---

## Workflow 4: Developer Application Creation & SDK Request

1. **Enrollment (`POST /api/v1/developers/enroll`):** Authenticated user sets `is_developer = true` via `DeveloperService.enrollDeveloper()`; frontend calls `refreshProfile()`.
2. **App Creation (`POST /api/v1/applications`):** `requireDeveloper` -> `DeveloperService.createApplication()` creates the `applications` row + **two initial keys** in `application_api_keys` (`pk_*` publishable key + `sk_*` secret key, returning `rawSecretKey` once).
3. **External SDK Call (`POST /api/v1/sdk/v1/auth/verify-token`):**
   - External backend sends `X-API-Key: sk_live_...` + `{ token }`.
   - `createAppKeyMiddleware` hashes the key with SHA-256, verifies `key_type === "secret"`, checks `scopes.includes("auth:read")`, and asynchronously records `application_api_usage`.
   - `DeveloperController.sdkVerifyToken` verifies the user JWT via `TokenService.verifyAccessToken()` and returns `{ valid: true, claims }`.
