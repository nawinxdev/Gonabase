# 13. Code Walkthrough

This walkthrough traces GoNaBase in **execution order**, from server boot and request handling to frontend session hydration.

---

## 1. Backend Entry & Composition (`server.ts` -> `di-container.ts` -> `app.ts`)

1. **`backend/src/server.ts`:**
   - Calls `createContainer()` to build all dependencies.
   - Passes `container` to `createApp(container)` and starts listening on `env.PORT` (`5000`).
   - Hooks `SIGINT`/`SIGTERM` to close the HTTP server and `container.close()` (`pool.end()`).
2. **`backend/src/di-container.ts`:**
   - Checks if all 8 core repositories are provided in `overrides`. If not, calls `createDatabase()`.
   - Instantiates repositories (`UserRepository`, `SessionRepository`, etc.), utility services (`TokenService`, `createEmailService()`, `CloudinaryAvatarStorageService`), domain services (`AuthService`, `OAuthService`, `OrganizationService`, `DeveloperService`, etc.), and controllers.
3. **`backend/src/app.ts` (`createApp`):**
   - Applies `helmet()`, dynamic `cors(...)` (checking `env.ALLOWED_ORIGINS` or per-app `allowed_domains` for `/api/v1/sdk/*`), `compression()`, `cookieParser()`, `express.json({ limit: "4mb" })`, `requestLogger`, and `apiLimiter`.
   - Mounts `GET /health` and `createApiRouter(container)` at `/api/v1`.
   - Ends with a 404 catch-all (`NotFoundError`) and `errorHandler`.

---

## 2. Tracing a Protected Backend Request (`authenticate` -> `Controller` -> `Service` -> `Repository`)

Example: **`PATCH /api/v1/users/me`** (Update profile):

1. **Router (`backend/src/routes/user.routes.ts`):**
   - Router-level middleware runs `authenticate` and `requireVerifiedEmail`.
   - Route-level middleware runs `validate(updateProfileSchema)` (`backend/src/middleware/validate.middleware.ts`), which parses `req.body` with Zod and throws `ValidationError` on failure.
2. **Auth Middleware (`backend/src/middleware/auth.middleware.ts`):**
   - Extracts `Bearer <token>` from `Authorization` header.
   - Calls `tokenService.verifyAccessToken(token)` -> decodes `sub` (`userId`), `sid` (`sessionId`), `role`, `orgId`, `orgRole`.
   - Queries `sessionRepository.findActiveById(payload.sid)` to confirm the session is neither expired nor revoked.
   - Attaches `req.auth = { userId, sessionId, email, emailVerified, role, orgId, orgRole }`.
3. **Controller (`backend/src/controllers/user.controller.ts`):**
   - `updateProfile` passes `req.auth!.userId` and `req.body` to `userService.updateProfile(...)` and returns `ApiResponse.success(res, { user })`.
4. **Service & Repository (`user.service.ts` -> `user.repository.ts`):**
   - `UserService.updateProfile` updates allowed profile fields via `userRepository.updateProfile(...)` (parameterized `UPDATE users SET ... WHERE id = $1 RETURNING *`) and maps the DB `UserEntity` through `toPublicUser()` (stripping `password_hash`, `mfa_secret_encrypted`, and `private_metadata`).

---

## 3. Tracing Frontend Boot & Authenticated Requests (`app-providers.tsx` -> `auth-context.tsx` -> `api.ts`)

1. **`frontend/app/layout.tsx` -> `frontend/components/providers/app-providers.tsx`:**
   - Mounts `ThemeProvider`, `QueryClientProvider`, `TooltipProvider`, `AuthProvider`, and `<Toaster />`.
2. **`frontend/context/auth-context.tsx` (`AuthProvider`):**
   - On mount, `useEffect` runs `bootstrapSession()`:
     ```ts
     const refreshResult = await refreshAccessToken()
     if (!refreshResult) { setUser(null); return }
     const meRes = await authApi.getMe()
     setUser(meRes.data.user)
     setSessionId(refreshResult.sessionId)
     ```
   - While `isLoading` is `true`, `ProtectedRoute` and `PublicOnlyRoute` (`frontend/components/auth/route-guards.tsx`) render `LoaderScreen` (`frontend/components/ui/loader-screen.tsx`).
3. **`frontend/lib/api.ts` (`apiClient`):**
   - Request interceptor attaches `Authorization: Bearer <accessToken>` from module memory.
   - Response interceptor catches `401`, calls `refreshAccessToken()` (protected by Web Locks + `BroadcastChannel`), updates the in-memory token, and retries the failed request transparently.
   - If refresh fails, `onSessionExpiredCallback()` clears React Query cache + auth state and shows a toast.
