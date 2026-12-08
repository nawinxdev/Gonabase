# 12. System Design Concepts

This document identifies the **real system design concepts** implemented in GoNaBase's source code—explaining what each is, where it lives, its trade-offs, and how to scale it.

---

## 1. Refresh Token Rotation & Replay Detection
- **Definition:** Every time a refresh token is exchanged for a new access token, the old refresh token is marked `revoked_at` and linked (`replaced_by_token_id`) to a newly issued token.
- **Where Implemented:** `AuthService.refresh()` (`backend/src/services/auth.service.ts`) + `RefreshTokenRepository.findByHashForUpdate()` (`backend/src/repositories/refresh-token.repository.ts`).
- **How It Works:** Runs inside `withTransaction()`. Locks the token row with `FOR UPDATE`. If `revoked_at` is already set, it assumes token theft/replay and revokes **all** refresh tokens and the parent session (`REFRESH_TOKEN_REUSE`).
- **Without It:** A stolen refresh cookie could be used silently until expiration.
- **Limitation & Scale:** Requires a DB write on every refresh; at high scale, hot session/token lookups can be fronted by Redis or partitioned by `created_at`.

## 2. Distributed-Safe Client Refresh Synchronization (Web Locks + `BroadcastChannel`)
- **Definition:** Coordinating token refresh across concurrent HTTP requests and multiple browser tabs so a rotating refresh token is never sent twice.
- **Where Implemented:** `refreshAccessToken()` in `frontend/lib/api.ts`.
- **How It Works:** Deduplicates in-tab calls via `activeRefreshPromise`, acquires `navigator.locks.request("gonabase_refresh_lock", ...)`, and broadcasts `TOKEN_REFRESHED` via `BroadcastChannel("gonabase_auth_sync")`.
- **Without It:** Opening two tabs simultaneously or firing parallel dashboard queries on an expired JWT would trigger `REFRESH_TOKEN_REUSE` and unexpectedly log the user out.

## 3. Hybrid Stateless + Stateful Session Validation
- **Definition:** Access tokens are self-contained HS256 JWTs, **paired** with a stateful database session check on every protected route.
- **Where Implemented:** `createAuthMiddleware` (`backend/src/middleware/auth.middleware.ts`) calling `sessionRepository.findActiveById(payload.sid)`.
- **Advantage:** Instant session revocation (logout, password reset, admin suspension) without waiting 15 minutes for JWT expiry.
- **Limitation & Scale:** Adds 1 PostgreSQL `SELECT` per authenticated API request; at high QPS, cache active `session_id`s in Redis with TTL and explicit invalidation on revoke.

## 4. Dependency Injection & Interface Segregation
- **Definition:** Services depend on TypeScript repository interfaces (`IUserRepository`, `IEmailService`, etc.) wired in a single composition root (`backend/src/di-container.ts`).
- **Advantage:** Integration tests (`backend/tests/integration/*.test.ts`) run full HTTP routes via `supertest` against fast `InMemory*Repository` implementations (`backend/tests/helpers/in-memory-stores.ts`) with zero DB setup.

## 5. Multi-Tenant RBAC with Customizable Permission Matrices
- **Definition:** Tenant isolation via `organization_members` + per-org customizable role-to-permission mappings (`organization_role_permissions`).
- **Where Implemented:** `createRequireOrgMemberMiddleware` & `requireOrgPermission` (`backend/src/middleware/organization.middleware.ts`).
- **Advantage:** Different organizations can customize what `admin`, `member`, and `viewer` can do without code changes.

## 6. Connection Pooling & ACID Transactions
- **Definition:** Reusing a bounded pool of PostgreSQL TCP connections (`max: env.DB_POOL_MAX`, default `20`) and wrapping multi-step mutations in `BEGIN ... COMMIT / ROLLBACK`.
- **Where Implemented:** `createDatabase` in `backend/src/config/database.ts`.
- **Without It:** Partial failures (e.g., creating a user without inserting their verification token, or creating an org without its owner membership) would corrupt state.
- **Scale Improvement:** Add `PgBouncer` in transaction-pooling mode in front of PostgreSQL for serverless/multi-replica deployments.

## 7. Tiered Rate Limiting
- **Definition:** Applying stricter request quotas to sensitive endpoints (`/login`, `/otp/request`, `/mfa/verify`) than general API reads.
- **Where Implemented:** `backend/src/middleware/rate-limit.middleware.ts` (`apiLimiter`, `authLimiter`, `otpRequestLimiter`, `mfaVerifyLimiter`, `refreshLimiter`).
- **Limitation & Scale:** Uses `express-rate-limit`'s default **in-memory store**; in multi-instance deployments, swap in `rate-limit-redis` so limits are shared across all backend pods.
