# 4. System Architecture

## Overall Architecture

GoNaBase follows a **decoupled client-server architecture**:
- **Frontend (`frontend/`):** A Next.js 16 App Router SPA/hybrid client running on port `3000`. All authenticated workspace pages run as Client Components (`"use client"`) wrapped in `WorkspaceShell` -> `ProtectedRoute`.
- **Backend (`backend/`):** An Express 4 REST API running on port `5000`, structured in a **strict 4-layer architecture**:
  1. **Routes & Middleware** (`routes/`, `middleware/`) — HTTP routing, rate limiting, CORS, CSRF, Zod validation, authentication/RBAC guards.
  2. **Controllers** (`controllers/`) — Parse HTTP `req`, call service methods, set/clear cookies, format `ApiResponse`.
  3. **Services** (`services/`) — Pure business logic, transaction orchestration (`withTransaction`), token/crypto operations, external API calls.
  4. **Repositories** (`repositories/`) — Parameterized PostgreSQL queries (`pg`) behind TypeScript interfaces (`IUserRepository`, `ISessionRepository`, etc.).

---

## High-Level System Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Client Tier (Browser)"]
        UI["Next.js Pages & Components"]
        RQ["TanStack React Query"]
        AC["AuthContext (Memory JWT)"]
        AX["Axios Client + Interceptors"]
        UI --> RQ --> AX
        UI --> AC --> AX
    end

    subgraph Security["Express Edge Middleware (backend/src/app.ts)"]
        H["helmet() + cors()"]
        RL["express-rate-limit"]
        VAL["Zod validate()"]
        AUTH["authenticate / requireAdmin / requireOrgMember"]
    end

    subgraph Domain["Backend Domain Layers"]
        CTRL["Controllers (10)"]
        SVC["Services (15)"]
        REPO["Repositories (10)"]
        CTRL --> SVC --> REPO
    end

    subgraph DataExt["Data & External Services"]
        PG[("PostgreSQL 16 (20 Tables)")]
        MAIL["Brevo / Resend / SMTP"]
        CLD["Cloudinary REST API"]
        OAP["Google / GitHub OAuth"]
    end

    AX -->|"HTTPS + Bearer JWT + Cookies"| H --> RL --> VAL --> AUTH --> CTRL
    REPO --> PG
    SVC --> MAIL
    SVC --> CLD
    SVC --> OAP
```

---

## Request-Response Lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant C as Next.js Client (Axios)
    participant E as Express Global Middleware
    participant R as Route Middleware (Auth / Validate)
    participant Ctrl as Controller
    participant Svc as Service
    participant Repo as Repository (PostgreSQL)

    C->>E: HTTP Request + Authorization: Bearer <jwt>
    E->>E: helmet -> cors -> cookieParser -> json(4mb) -> requestLogger -> apiLimiter
    E->>R: Route matched (/api/v1/...)
    R->>R: Rate limiter -> authenticate (JWT + active session check) -> RBAC -> validate(Zod)
    alt Validation or Auth fails
        R-->>E: next(AppError)
        E-->>C: errorHandler -> { status: "error", code, message, errors? }
    else Valid request
        R->>Ctrl: Invoke controller handler
        Ctrl->>Svc: Call business logic method
        Svc->>Repo: Execute SQL / withTransaction
        Repo-->>Svc: Typed Entity
        Svc-->>Ctrl: Domain Result
        Ctrl-->>C: ApiResponse.success -> { status: "success", data }
    end
```

---

## Design Patterns Used

| Pattern | Where Used | Purpose |
|---|---|---|
| **Dependency Injection (Composition Root)** | `backend/src/di-container.ts` | Centralizes wiring of all repos, services, controllers, and middleware; enables `ContainerOverrides` in Vitest integration tests. |
| **Repository Pattern** | `backend/src/repositories/*.ts` | Abstracts SQL queries behind interfaces (`IUserRepository`, etc.) so services do not contain raw SQL. |
| **Envelope Response Pattern** | `backend/src/utils/response.ts` | Standardizes every API response to `{ status: "success" \| "error", ... }`. |
| **Centralized Error Hierarchy** | `backend/src/utils/errors.ts` & `error-handler.middleware.ts` | Converts typed `AppError` subclasses (`ValidationError`, `NotFoundError`, etc.) into consistent HTTP status codes. |
| **Token Rotation + Reuse Detection** | `AuthService.refresh()` | Invalidates entire session tree if a previously rotated refresh token is replayed. |
| **Provider / Strategy Pattern** | `EmailService` & `AvatarStorageService` | Selects Brevo -> Resend -> SMTP -> Dev logger (and Cloudinary -> Data URL fallback) based on env configuration. |
| **Guard / Shell Pattern (Frontend)** | `ProtectedRoute`, `PublicOnlyRoute`, `WorkspaceShell` | Declaratively protects routes and renders `LoaderScreen` while session bootstrap completes. |

---

## Security Boundaries

1. **Browser <-> Express API:** Protected by `cors` allowlist (`ALLOWED_ORIGINS` or per-app `allowed_domains` for `/api/v1/sdk/*`), `helmet`, `HttpOnly` refresh/device cookies, and `X-Requested-With: GoNaBase` CSRF check on cookie-mutating endpoints (`/refresh`, `/logout`).
2. **Express API <-> External SDK Consumers:** `/api/v1/sdk/v1/*` uses `createAppKeyMiddleware` to distinguish **publishable keys** (`pk_*`, safe for browser/CORS) from **secret keys** (`sk_*`, server-to-server only, hashed with SHA-256 in DB, scope-checked).
3. **Express API <-> PostgreSQL:** Parameterized queries (`$1, $2, ...`) prevent SQL injection; sensitive secrets (`mfa_secret_encrypted`) are encrypted with AES-256-GCM before storage.
