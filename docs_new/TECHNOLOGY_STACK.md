# 3. Technology Stack

This document explains **what** each major technology is, **why** GoNaBase uses it, **where** it lives in the codebase, and its **trade-offs**.

---

## Backend Stack

| Technology | Version | Role | Where Implemented |
|---|---|---|---|
| **Node.js + TypeScript** | Node 22 (Docker) / TS `^5.7.3` | Runtime & static typing (`NodeNext` ESM) | `backend/tsconfig.json`, `backend/Dockerfile` |
| **Express** | `^4.21.2` | HTTP server, routing, middleware pipeline | `backend/src/app.ts`, `backend/src/routes/*.ts` |
| **PostgreSQL (`pg`)** | PG 16 (Docker) / `pg ^8.13.3` | Relational database & connection pool (raw parameterized SQL) | `backend/src/config/database.ts`, `backend/migrations/*.sql` |
| **Argon2 (`argon2`)** | `^0.41.1` | Memory-hard password hashing (`Argon2id`) | `backend/src/utils/crypto.ts` |
| **JSON Web Token (`jsonwebtoken`)** | `^9.0.2` | Signing & verifying short-lived HS256 access tokens | `backend/src/services/token.service.ts` |
| **OTPAuth (`otpauth`) & `qrcode`** | `^9.6.0` / `^1.5.4` | TOTP MFA generation/verification & QR data URLs | `backend/src/services/mfa.service.ts` |
| **Zod** | `^4.6.7` | Env validation & HTTP request body/query/param validation | `backend/src/config/env.ts`, `backend/src/schemas/*.ts` |
| **Helmet & CORS** | `^8.0.0` / `^2.8.5` | Security headers & dynamic origin allowlisting | `backend/src/app.ts` |
| **express-rate-limit** | `^7.5.0` | Sliding/fixed-window rate limiting per IP | `backend/src/middleware/rate-limit.middleware.ts` |
| **Nodemailer** | `^10.6.3` | SMTP email transport (fallback after Brevo/Resend HTTP APIs) | `backend/src/services/email.service.ts` |
| **ua-parser-js** | `^2.0.10` | Parses `User-Agent` into browser, OS, and device type | `backend/src/utils/device.ts` |
| **Pino + pino-pretty** | `^9.6.0` / `^13.0.0` | High-throughput structured JSON logging | `backend/src/utils/logger.ts`, `backend/src/middleware/request-logger.middleware.ts` |
| **Vitest + Supertest** | `^5.1.2` / `^7.0.0` | Unit & HTTP integration testing | `backend/vitest.config.ts`, `backend/tests/**/*.test.ts` |

### Key Backend Deep Dives

#### 1. Raw `pg` Pool instead of Prisma / Drizzle ORM
- **What & Why:** Uses `pg.Pool` directly with SQL migration files (`001`–`005`) and repository classes.
- **Problem Solved:** Full control over `SELECT ... FOR UPDATE` row locking (critical for refresh token rotation and OTP attempt counting), partial unique indexes (`WHERE revoked_at IS NULL`), and zero ORM runtime overhead.
- **Trade-off:** Requires writing SQL queries and row-mapping functions manually (`backend/src/repositories/*.ts`).
- **Actual Example (`backend/src/config/database.ts`):**
  ```ts
  async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  ```

#### 2. Argon2id (`argon2`) instead of `bcrypt`
- **What & Why:** Memory-hard password hashing (`memoryCost: 65536` = 64 MiB, `timeCost: 3`, `parallelism: 1`).
- **Problem Solved:** Resists GPU/ASIC brute-force cracking far better than `bcrypt` or SHA-256.
- **Actual Example (`backend/src/utils/crypto.ts`):**
  ```ts
  export async function hashPassword(plain: string): Promise<string> {
    return argon2.hash(plain, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
  }
  ```

---

## Frontend Stack

| Technology | Version | Role | Where Implemented |
|---|---|---|---|
| **Next.js (App Router)** | `16.4.6` | Routing, SSR shell, security headers (`next.config.ts`) | `frontend/app/**`, `frontend/next.config.ts` |
| **React** | `19.3.1` | Component UI runtime | `frontend/components/**` |
| **Tailwind CSS v4** | `^4` | Utility-first styling + `@theme` OKLCH design tokens | `frontend/app/globals.css`, `frontend/postcss.config.mjs` |
| **shadcn/ui + Radix UI** | `^4.23.1` / `^1.8.1` | Accessible UI primitives (Dialogs, Tabs, Sidebar, Tables) | `frontend/components/ui/*.tsx` |
| **TanStack React Query** | `^5.108.4` | Server-state caching, loading states, query invalidation | `frontend/components/providers/app-providers.tsx`, `frontend/hooks/*.ts` |
| **Axios** | `^1.21.1` | HTTP client with interceptors for Bearer injection & `401` refresh | `frontend/lib/api.ts` |
| **React Hook Form + Zod** | `^7.92.0` / `^4.6.7` | Schema-driven form state & field error mapping | `frontend/schemas/auth.schemas.ts`, `frontend/app/(auth)/**` |
| **Sonner** | `^2.0.8` | Toast notifications (`toast.success`, `toast.error`) | `frontend/components/ui/sonner.tsx` |
| **next-themes** | `^0.4.6` | Light/Dark theme switching (`"d"` hotkey + `ThemeToggle`) | `frontend/components/theme-provider.tsx` |
| **Lucide React & input-otp** | `^1.86.0` / `^1.5.0` | SVG icons & 6-digit OTP input slots | `frontend/app/(auth)/login/page.tsx`, `frontend/components/**` |

### Key Frontend Deep Dive: Axios + Web Locks + `BroadcastChannel`
- **Problem Solved:** If 5 API requests return `401 Unauthorized` simultaneously when the 15-minute access token expires (or across multiple open browser tabs), naive refresh logic fires 5 `/refresh` calls—and because refresh tokens **rotate** on every use, calls #2–#5 would trigger `REFRESH_TOKEN_REUSE` and revoke the user's entire session!
- **How It Works (`frontend/lib/api.ts`):**
  1. In-tab deduplication via a shared `activeRefreshPromise`.
  2. Cross-tab serialization via `navigator.locks.request("gonabase_refresh_lock", ...)`.
  3. Cross-tab token sharing via `BroadcastChannel("gonabase_auth_sync")`, skipping redundant refreshes if another tab refreshed within the last 5 seconds.
