# GoNaBase Full-Stack Authentication Binding — Implementation Plan

## Goal Description

Separate **GoNaBase** cleanly into `backend/` (Express + TypeScript + PostgreSQL + Argon2id) and `frontend/` (Next.js App Router + TypeScript + Tailwind CSS v4 + shadcn/ui), and bind every backend authentication endpoint to a polished, accessible, flaw-free frontend experience with strict credential validation, automatic token refresh, session management, dark mode toggle, and Sonner toast notifications.

### Frontend Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Framework** | **Next.js (App Router)** + React 19 + TypeScript | File-system routing with route groups (`(auth)`, `(protected)`), RSC support, and production-ready bundling. |
| **Styling & Design System** | **Tailwind CSS v4** + **shadcn/ui** (`radix-nova`) | Accessible Radix primitives owned as source code in `src/components/ui/`, using semantic CSS tokens. |
| **Theme Switching** | **`next-themes`** | Flicker-free light-first theme with persistent light/dark/system toggle wired into shadcn & Sonner. |
| **Form State & Validation** | **React Hook Form** + **Zod** (`@hookform/resolvers`) | Performant uncontrolled form state with Zod schemas mirroring backend rules + field-level backend error mapping. |
| **Server State & Caching** | **TanStack Query (`@tanstack/react-query`)** | Declarative queries/mutations for profile (`users/me`), active sessions (`sessions`), and cache invalidation on auth transitions. |
| **HTTP Client** | **Axios** (`withCredentials: true`) | Clean request/response interceptors for Bearer token attachment and single-flight automatic refresh on `401`. |
| **Notifications** | **Sonner** (via shadcn `sonner`) | Accessible, theme-aware toast feedback for every auth action and error state. |
| **Icons** | **`lucide-react`** | Consistent stroke-weight SVG icons matching shadcn's `lucide` icon library. |

---

## User Review Required

> [!IMPORTANT]
> **Local Port Alignment (`frontend:3000` vs `backend:4000`)**
> Next.js runs on port `3000` by default, which conflicts with the backend's current `PORT=3000`.
> - **Proposed**: Run **Frontend (Next.js)** on `http://localhost:3000` and **Backend (Express)** on `http://localhost:4000`.
> - We will update `backend/.env.example` (and `backend/.env` if you approve) to:
>   - `PORT=4000`
>   - `APP_URL=http://localhost:4000`
>   - `CLIENT_URL=http://localhost:3000`
>   - `ALLOWED_ORIGINS=http://localhost:3000,http://localhost:4000`
> - Both origins share `localhost`, so `SameSite=Lax` `HttpOnly` refresh cookies are sent automatically with `withCredentials: true`.

> [!NOTE]
> **Access Token Storage Strategy**
> The short-lived JWT access token is stored **strictly in memory** (never in `localStorage` or `sessionStorage`) to eliminate XSS token exfiltration. Persistent sessions across page reloads are restored seamlessly via the `HttpOnly` refresh cookie (`POST /api/v1/auth/refresh`).

---

## Architecture & Auth Binding Flow

### Directory Layout

```text
GoNa_Base/
├── docker-compose.yml              # Local PostgreSQL 16 service
├── .gitignore
├── docs/
├── backend/                        # Existing Express + TS + PostgreSQL auth API (moved cleanly)
│   ├── src/
│   ├── migrations/
│   ├── tests/
│   ├── .env / .env.example
│   └── package.json
└── frontend/                       # New Next.js App Router + shadcn/ui application
    ├── src/
    │   ├── app/
    │   │   ├── layout.tsx          # Root layout: ThemeProvider, QueryProvider, AuthProvider, Toaster
    │   │   ├── globals.css         # GoNaBase cobalt-alabaster semantic design tokens
    │   │   ├── (auth)/
    │   │   │   ├── login/page.tsx
    │   │   │   ├── register/page.tsx
    │   │   │   ├── verify-email/page.tsx
    │   │   │   ├── forgot-password/page.tsx
    │   │   │   └── reset-password/page.tsx
    │   │   └── (protected)/
    │   │       └── page.tsx        # Account & Security workspace (Profile + Sessions)
    │   ├── components/
    │   │   ├── ui/                 # shadcn/ui components
    │   │   ├── providers/          # AppProviders (Theme, QueryClient, Auth)
    │   │   └── auth/               # AuthShell, PasswordInput, ThemeToggle, RouteGuards
    │   ├── hooks/                  # TanStack Query hooks (useAuthMutations, useSessions)
    │   ├── lib/                    # axios api client + single-flight refresh interceptor
    │   ├── schemas/                # Zod validation schemas matching backend rules
    │   └── types/                  # Shared API response & domain TypeScript interfaces
    ├── components.json
    ├── .env.local / .env.example
    └── package.json
```

### Token & Refresh Binding Sequence

```mermaid
sequenceDiagram
    participant UI as Next.js UI (localhost:3000)
    participant API as Axios Client + Interceptor
    participant BE as Express API (localhost:4000)

    UI->>API: POST /api/v1/auth/login (email, password)
    API->>BE: Credentials + withCredentials: true
    BE-->>API: 200 { accessToken, sessionId, user } + Set-Cookie (HttpOnly refresh)
    API->>UI: Store accessToken in memory, cache user in AuthContext

    UI->>API: GET /api/v1/sessions (Bearer accessToken)
    API->>BE: Authorization: Bearer <expired_token>
    BE-->>API: 401 Unauthorized
    API->>BE: POST /api/v1/auth/refresh (sends HttpOnly cookie, single-flight)
    BE-->>API: 200 { accessToken } + rotated Set-Cookie
    API->>BE: Retry GET /api/v1/sessions (new Bearer accessToken)
    BE-->>UI: 200 { sessions }
```

---

## Design System Plan (`frontend-design` + `ui-ux-pro-max` + `shadcn`)

- **Palette (Light-first Crisp Engineering UI + Dark Mode)**:
  - Light canvas `--background`: Cool alabaster `#F8FAFC` (`oklch(0.985 0.004 255)`)
  - Surface `--card`: Pure white `#FFFFFF` with slate hairline `--border` `#E2E8F0`
  - Ink `--foreground`: Deep slate `#0F172A`, muted `#475569`
  - Brand `--primary`: Authoritative engineering cobalt `#1E3A8A` (`oklch(0.36 0.145 262)`) with `#F8FAFC` foreground
  - Destructive `--destructive`: `#DC2626`
  - Dark mode: Slate-obsidian `#0F172A` canvas, `#162032` card, elevated luminous cobalt `#60A5FA` primary with 4.5:1+ WCAG contrast.
- **Typography**: `Geist` variable sans-serif for crisp UI hierarchy + `Geist Mono` strictly for user IDs, session IDs, IP addresses, and verification/reset tokens. Plain sentence-case labels, active-voice CTAs ("Sign in", "Create account", "Verify email", "Send reset link", "Reset password", "Sign out", "Revoke").
- **shadcn Component Discipline**:
  - Forms built strictly with `FieldGroup` + `Field` + `FieldLabel` + `FieldDescription` + `FieldError` (`data-invalid` on `Field`, `aria-invalid` on control).
  - Password visibility toggles built with `InputGroup` + `InputGroupInput` + `InputGroupAddon` + `InputGroupButton`.
  - Loading buttons compose `<Spinner data-icon="inline-start" />` + `disabled`.
  - Full `Card` composition (`CardHeader`/`CardTitle`/`CardDescription`/`CardContent`/`CardFooter`), `Alert`, `Badge`, `Separator`, `Skeleton`, `Tabs`, `Avatar` + `AvatarFallback`, `AlertDialog`, and `Sonner` toasts.

---

## Proposed Changes

### 1. Workspace Separation (`backend/`)

#### [MODIFY] Root workspace structure
- Move existing backend files (`src/`, `migrations/`, `tests/`, `dist/`, `node_modules/`, `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `.env`, `.env.example`) into `backend/`.
- Keep `docker-compose.yml`, `.gitignore`, and `docs/` at the workspace root.
- Update `backend/.env.example` and `backend/.env` ports (`PORT=4000`, `APP_URL=http://localhost:4000`, `CLIENT_URL=http://localhost:3000`, `ALLOWED_ORIGINS=http://localhost:3000,http://localhost:4000`).

---

### 2. Next.js + shadcn/ui Initialization (`frontend/`)

#### [NEW] `frontend/` (via `npx shadcn@latest init --name frontend --base radix --preset nova --template next --no-monorepo -y`)
- Install shadcn/ui components via CLI:
  `button`, `card`, `input`, `field`, `input-group`, `alert`, `badge`, `separator`, `skeleton`, `spinner`, `tabs`, `avatar`, `alert-dialog`, `sonner`
- Install runtime dependencies:
  `axios`, `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, `next-themes`
- Add `frontend/.env.example` & `frontend/.env.local` with `NEXT_PUBLIC_API_URL=http://localhost:4000`.

---

### 3. API Client, Validation Schemas & Providers

#### [NEW] `frontend/src/types/auth.ts`
- Typed contracts for `ApiSuccessResponse<T>`, `ApiErrorResponse`, `FieldError`, `PublicUser`, `PublicSession`, `LoginResponseData`, `RefreshResponseData`.

#### [NEW] `frontend/src/schemas/auth.schemas.ts`
- Zod schemas (`registerSchema`, `loginSchema`, `verifyEmailSchema`, `resendVerificationSchema`, `forgotPasswordSchema`, `resetPasswordSchema`) matching `backend/src/schemas/auth.schemas.ts` (email trim/lowercase, 10+ chars with upper/lower/digit/special, password confirmation check) plus exported `passwordRules` array for the live strength checklist.

#### [NEW] `frontend/src/lib/api.ts`
- Configured `axios` instance (`baseURL: process.env.NEXT_PUBLIC_API_URL`, `withCredentials: true`).
- Request interceptor attaching `Authorization: Bearer <accessToken>` from in-memory store.
- Response interceptor handling `401` with a **single-flight refresh queue** calling `POST /api/v1/auth/refresh`, retrying queued requests with the new token, and invoking the session-expired handler on failure.
- Normalized `ApiClientError` preserving `statusCode`, `code`, `message`, and `errors: FieldError[]` for React Hook Form `setError(...)` binding.

#### [NEW] `frontend/src/components/providers/app-providers.tsx` & `frontend/src/context/auth-context.tsx`
- `"use client"` root provider stack: `ThemeProvider` (`next-themes`) → `QueryClientProvider` (`@tanstack/react-query`) → `AuthProvider` → `<Toaster richColors position="top-right" />`.
- `AuthProvider` bootstraps existing cookie sessions on mount via `refreshAccessToken()` → `GET /api/v1/users/me`, exposes `user`, `sessionId`, `isLoading`, `isAuthenticated`, and clears React Query cache on logout.

#### [NEW] `frontend/src/hooks/use-auth-queries.ts`
- TanStack Query hooks: `useLoginMutation`, `useRegisterMutation`, `useVerifyEmailMutation`, `useResendVerificationMutation`, `useForgotPasswordMutation`, `useResetPasswordMutation`, `useLogoutMutation`, `useLogoutAllMutation`, `useSessionsQuery`, `useTerminateSessionMutation`.

---

### 4. Shared Auth UI & Pages

#### [NEW] `frontend/src/components/auth/auth-shell.tsx`, `password-input.tsx`, `theme-toggle.tsx`, `route-guards.tsx`
- `AuthShell`: Split-panel desktop layout (deep cobalt brand anchor on left + form stage on right + top-right `ThemeToggle`; responsive single column on mobile).
- `PasswordInput`: shadcn `InputGroup` + `InputGroupInput` + `InputGroupAddon` + `InputGroupButton` with optional live password rules checklist.
- `RouteGuards`: `ProtectedRoute` and `PublicOnlyRoute` using `Skeleton` placeholders while session restoration runs.

#### [NEW] Auth Pages (`frontend/src/app/(auth)/...`)
- `login/page.tsx`: React Hook Form + Zod validation, inline field errors, smart `EMAIL_NOT_VERIFIED` alert with one-click resend verification, Sonner toasts.
- `register/page.tsx`: Optional name, email, password with live checklist, confirm password, `409 EMAIL_EXISTS` inline error mapping onto the email field.
- `verify-email/page.tsx`: Auto-verifies `?token=...` links, manual token entry form for dev convenience, and resend verification form.
- `forgot-password/page.tsx`: Email form with anti-enumeration confirmation state and link to `/reset-password`.
- `reset-password/page.tsx`: Prefills `?token=...`, validates new password + confirmation, resets password, toasts success, redirects to `/login`.

#### [NEW] Protected Workspace (`frontend/src/app/(protected)/page.tsx`)
- Top header with GoNaBase wordmark, `ThemeToggle`, user `Avatar`/`AvatarFallback`, and Sign Out button.
- `Tabs`:
  - **Account**: Verified status `Badge`, profile metadata, and a "Rotate session token" action to verify live refresh rotation.
  - **Sessions**: TanStack Query-powered list of active sessions (`GET /api/v1/sessions`), current-device `Badge`, individual "Revoke" action (`DELETE /api/v1/sessions/:sessionId`), and `AlertDialog`-confirmed "Sign out all devices" (`POST /api/v1/auth/logout-all`).

---

## Verification Plan

### Automated Checks
1. **Backend build & full test suite**:
   ```powershell
   npm --prefix backend run typecheck
   npm --prefix backend run build
   npm --prefix backend test
   ```
2. **Frontend typecheck & production build**:
   ```powershell
   npm --prefix frontend run typecheck
   npm --prefix frontend run build
   ```

### Manual End-to-End Verification
1. Start PostgreSQL (`docker compose up -d`), run migrations & start backend on `:4000` (`cd backend && npm run migrate && npm run dev`).
2. Start Next.js frontend on `:3000` (`cd frontend && npm run dev`).
3. Walk through the full flow at `http://localhost:3000`:
   - Register with weak password → verify inline Zod errors; register with valid credentials → verify toast & redirect to `/verify-email`.
   - Try duplicate email → verify `409` inline error on email field.
   - Try login before verification → verify `EMAIL_NOT_VERIFIED` alert & resend button.
   - Verify email using token from backend console log → sign in → confirm redirect to Account & Security workspace.
   - Reload page → confirm session persists via `HttpOnly` refresh cookie.
   - Test "Rotate session token", inspect Sessions tab, revoke a session, test "Sign out", and test Forgot/Reset Password end to end.
