# 6. Frontend Architecture

## Overview

The GoNaBase frontend (`frontend/`) is built with **Next.js 16.4.6** (App Router) and **React 19.3.1**. Because GoNaBase is an interactive authentication and console application using in-memory JWT access tokens + `HttpOnly` refresh cookies, most routes run as Client Components (`"use client"`) inside a shared provider tree.

---

## Provider Hierarchy (`frontend/app/layout.tsx` & `frontend/components/providers/app-providers.tsx`)

```text
RootLayout (Geist & Geist_Mono fonts)
 └── AppProviders
      ├── ThemeProvider (next-themes: light/dark + "d" hotkey)
      ├── QueryClientProvider (TanStack React Query: retry: false, refetchOnWindowFocus: false)
      ├── TooltipProvider (Radix UI)
      ├── AuthProvider (bootstraps session via refresh cookie -> getMe)
      │    └── {children}
      └── Toaster (Sonner: richColors, closeButton, bottom-right)
```

---

## Routing & Route Guards (`frontend/components/auth/route-guards.tsx`)

| Guard / Shell | Applied To | Behavior |
|---|---|---|
| **`PublicOnlyRoute`** | `/login`, `/register`, `/developer/register`, `/forgot-password`, `/magic-link` | Shows `LoaderScreen` while `isLoading`; redirects authenticated users to `/dashboard`. |
| **`ProtectedRoute`** | Wrapped inside `WorkspaceShell` for `/dashboard`, `/profile`, `/security`, `/devices`, `/history`, `/admin/users`, `/org/*`, `/developer/*` | Shows `LoaderScreen` while `isLoading`; redirects unauthenticated users to `/login`. |
| **Mixed / Public Routes** | `/` (Landing), `/verify-email`, `/reset-password`, `/oauth/callback`, `/invitations/accept` | Accessible regardless of auth state (`/invitations/accept` adapts UI based on `isAuthenticated`). |

---

## State Management & Data Fetching

GoNaBase splits state into **two clean layers**:

1. **Authentication Session State (`frontend/context/auth-context.tsx`):**
   - `AuthProvider` exposes `user`, `sessionId`, `isLoading`, `isAuthenticated`, `setSession()`, `clearSession()`, and `refreshProfile()`.
   - On mount, `bootstrapSession()` calls `refreshAccessToken()` (using the browser's `HttpOnly` refresh cookie) and then `authApi.getMe()` to hydrate `user`.
   - Registers a global session-expired handler (`registerSessionExpiredHandler`) that clears `user`, `sessionId`, and `queryClient.clear()` and shows `toast.error("Your session expired...")`.

2. **Server State (`frontend/hooks/` + TanStack React Query):**
   - **`use-auth-queries.ts`:** `authQueryKeys` (`providers`, `sessions`, `mfaStatus`, `devices`, `loginHistory`, `adminUsers`) + 30+ mutations for auth, MFA, sessions, devices, profile, and admin actions.
   - **`use-organization-queries.ts`:** `orgQueryKeys` (`myOrganizations`, `members`, `invitations`, `permissions`, `activity`, `myPendingInvitations`) + `useActiveOrganization()` helper computing `activeSummary`, `activeOrgId`, and `hasPermission(perm)`.
   - **`use-developer-queries.ts`:** `devQueryKeys` (`apps`, `app`, `keys`, `analytics`, `events`) + mutations for developer enrollment, app management, and API key rotation/revocation.

---

## HTTP Client & Silent Token Refresh (`frontend/lib/api.ts`)

`apiClient` is an Axios instance configured with `withCredentials: true` and `X-Requested-With: GoNaBase`.

- **Request Interceptor:** Reads `getAccessToken()` from module memory and sets `Authorization: Bearer <token>`.
- **Response Interceptor:**
  - On `401` (except `/auth/login`, `/auth/refresh`, `/auth/mfa/verify`, or `_retry`), calls `refreshAccessToken()`.
  - `refreshAccessToken()` prevents race conditions across both **concurrent requests in one tab** (`activeRefreshPromise`) and **multiple open browser tabs** (`navigator.locks.request("gonabase_refresh_lock", ...)` + `BroadcastChannel("gonabase_auth_sync")`).
  - Normalizes all Axios errors into `ApiClientError(message, statusCode, code, errors)`.

---

## Forms, Validation & Notifications

- **Forms:** Auth and account forms use `react-hook-form` + `@hookform/resolvers/zod` with schemas in `frontend/schemas/auth.schemas.ts`. Server-side `FieldError[]` arrays are mapped directly onto inputs via `form.setError(...)`.
- **Notifications:** API success/error responses are displayed via Sonner toasts (`toast.success` / `toast.error`), keeping auth cards uncluttered without inline `<Alert>` banners.
- **Styling & Theme:** Tailwind CSS v4 with OKLCH color variables in `frontend/app/globals.css`, custom blue SVG arrow cursors, `LoaderScreen` for route/session loading, and `next-themes` supporting Light and Dark modes.
