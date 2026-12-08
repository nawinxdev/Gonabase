# 7. Backend Architecture

## Overview

The GoNaBase backend (`backend/`) is a **Node.js + Express 4 + TypeScript** (`NodeNext` ESM) REST API backed by **PostgreSQL 16**. It is organized into strict, single-responsibility layers wired together at startup by a Dependency Injection container.

---

## Startup & Lifecycle (`backend/src/server.ts`)

1. `env` (`backend/src/config/env.ts`) loads `.env` via `dotenv.config()`, validates all variables with Zod, and enforces production checks.
2. `createContainer()` (`backend/src/di-container.ts`) instantiates the PostgreSQL `Pool`, 10 repositories, 15 services, 10 controllers, and auth/RBAC middleware.
3. `createApp(container)` (`backend/src/app.ts`) configures global middleware, `/health`, `/api/v1` routes, and `errorHandler`.
4. `app.listen(env.PORT)` starts the server and registers `SIGINT`/`SIGTERM` handlers for graceful HTTP + DB pool shutdown (with a 10-second force-exit safeguard).

---

## Layer Responsibilities

| Layer | Directory | Responsibility | Example Files |
|---|---|---|---|
| **Config & DB** | `src/config/`, `src/db/` | Env validation, `pg.Pool`, `withTransaction`, CLI migration & admin scripts | `env.ts`, `database.ts`, `migrate.ts` |
| **Middleware** | `src/middleware/` | Rate limiting, CORS, CSRF, Zod validation, JWT auth, RBAC, logging, error formatting | `auth.middleware.ts`, `organization.middleware.ts`, `developer.middleware.ts` |
| **Routes** | `src/routes/` | Mounts Express routers and chains middleware -> controller handlers | `index.ts`, `auth.routes.ts`, `organization.routes.ts`, `developer.routes.ts` |
| **Controllers** | `src/controllers/` | Extracts `req.body`/`params`/`query`/`cookies`, invokes services, sets cookies, sends `ApiResponse` | `auth.controller.ts`, `mfa.controller.ts`, `organization.controller.ts` |
| **Services** | `src/services/` | Core business logic, transaction boundaries, crypto, email, OAuth HTTP, Cloudinary | `auth.service.ts`, `oauth.service.ts`, `mfa.service.ts`, `email.service.ts` |
| **Repositories** | `src/repositories/` | Parameterized SQL queries (`$1, $2...`) and row-to-entity mapping | `user.repository.ts`, `session.repository.ts`, `organization.repository.ts` |
| **Schemas & Utils** | `src/schemas/`, `src/utils/` | Zod request schemas, Argon2id/AES-256-GCM/SHA-256 helpers, `AppError`, Pino logger | `auth.schemas.ts`, `crypto.ts`, `errors.ts`, `cookies.ts` |

---

## Express Middleware Pipeline (`backend/src/app.ts`)

```mermaid
flowchart LR
    Req["Incoming Request"] --> Trust["trust proxy (env.TRUST_PROXY)"]
    Trust --> Helmet["helmet() Security Headers"]
    Helmet --> Cors["Dynamic cors() (ALLOWED_ORIGINS or SDK app domains)"]
    Cors --> Comp["compression() + cookieParser()"]
    Comp --> Body["express.json / urlencoded (4mb limit)"]
    Body --> Log["requestLogger (Pino)"]
    Log --> Rate["apiLimiter (200/15m prod, 1000 dev)"]
    Rate --> Router["/health or /api/v1/*"]
    Router --> NotFound["Unmatched -> NotFoundError"]
    NotFound --> Err["errorHandler (AppError -> JSON)"]
```

---

## Dependency Injection (`backend/src/di-container.ts`)

`createContainer(overrides?: ContainerOverrides)` builds the `AppContainer` object:
- In production/dev, it calls `createDatabase()` and instantiates `Pg*` / SQL repositories (`UserRepository`, `SessionRepository`, etc.).
- In Vitest integration tests, `createContainer(overrides)` accepts in-memory repository mocks and `MockEmailService`—skipping PostgreSQL connection creation completely when all 8 core repositories are overridden.
- `withTransaction` wraps `db.withTransaction` when a real database is present, or runs `(fn) => fn(undefined)` for in-memory test stores.

---

## External Service Integrations

| Integration | Service File | Behavior |
|---|---|---|
| **Email Delivery** | `src/services/email.service.ts` | Priority chain: `BrevoHttpEmailService` (`BREVO_API_KEY`) -> `ResendHttpEmailService` (`RESEND_API_KEY`) -> `SmtpEmailService` (`SMTP_HOST` via `nodemailer`) -> `DevEmailService` (Pino log; disallowed in production). |
| **Avatar Storage** | `src/services/avatar-storage.service.ts` | `CloudinaryAvatarStorageService` signs upload/destroy REST calls with SHA-1 when `CLOUDINARY_*` vars are set; falls back to storing <= 500 KB base64 data URLs in `users.avatar_url` when unconfigured. |
| **OAuth Providers** | `src/services/oauth-client.service.ts` | `HttpOAuthProviderClient` exchanges PKCE codes and fetches user profiles from Google (`oauth2.googleapis.com` / `openidconnect.googleapis.com`) and GitHub (`github.com` / `api.github.com`). |
