# 1. Project Overview

## What is GoNaBase?

**GoNaBase** is a full-stack **Identity, Multi-Tenant Organization, and Developer Auth Platform**. It is designed as a self-hosted, production-structured authentication and tenant management system—similar in concept to Auth0 or Clerk—built with **TypeScript** across both frontend and backend and backed by **PostgreSQL**.

If you are new to full-stack engineering, think of GoNaBase as having three major roles:

1. **Identity Provider (Auth Core):** Registers users, hashes passwords securely, verifies emails, issues short-lived access tokens + rotating refresh cookies, and supports Google/GitHub OAuth, 6-digit Email OTP, Magic Links, and TOTP Multi-Factor Authentication (MFA).
2. **Multi-Tenant Organization Workspace:** Lets users create organizations (tenants), invite teammates via signed email tokens, assign roles (`owner`, `admin`, `member`, `viewer`), customize per-role permissions, and review audit logs.
3. **Developer Platform & SDK Gateway:** Lets developers enroll, register client applications, generate `pk_*` (publishable) and `sk_*` (secret) API keys, enforce allowed CORS domains and redirect URLs, and inspect API usage analytics and auth event logs.

---

## High-Level Component Map

```mermaid
flowchart LR
    Browser["Browser / Next.js 16 Frontend<br/>(Port 3000)"]
    ExtApp["External Client App<br/>(SDK Consumer)"]
    API["Express 4 REST API<br/>(Port 5000)"]
    PG["PostgreSQL 16<br/>(20 Tables)"]
    Email["Email Provider<br/>(Brevo / Resend / SMTP / Dev Log)"]
    Cloud["Cloudinary<br/>(Optional Avatar Storage)"]
    OAuth["Google / GitHub<br/>OAuth 2.0"]

    Browser -->|"Axios + Bearer JWT + HttpOnly Cookies"| API
    ExtApp -->|"X-GoNaBase-Publishable-Key / X-API-Key"| API
    API -->|"pg Pool (SQL + Transactions)"| PG
    API -->|"HTTPS / SMTP"| Email
    API -->|"Signed Upload / Destroy"| Cloud
    API -->|"PKCE Code Exchange"| OAuth
```

---

## Key Architectural Characteristics

- **Monorepo-style two-package layout:** `backend/` (Express + `pg`) and `frontend/` (Next.js App Router + React Query), orchestrated locally with `docker-compose.yml` for PostgreSQL 16 and Adminer.
- **No ORM:** All database queries use parameterized SQL via `pg` (`Pool` / `PoolClient`) inside dedicated repository classes (`backend/src/repositories/`).
- **Manual Dependency Injection:** `backend/src/di-container.ts` wires repositories, services, controllers, and middleware into an `AppContainer` object, making it easy to swap real PostgreSQL repositories for in-memory stores during integration testing.
- **Memory-only Access Tokens + HttpOnly Refresh Cookies:** The frontend never stores JWT access tokens in `localStorage` or `sessionStorage`; it keeps them in JavaScript module memory (`frontend/lib/api.ts`) and silently refreshes them using an `HttpOnly` cookie on page reload or `401` responses.

---

## Who Should Read What?

- **Beginners learning the project:** Start with [Folder Structure](FOLDER_STRUCTURE.md), [System Architecture](SYSTEM_ARCHITECTURE.md), and [Code Walkthrough](CODE_WALKTHROUGH.md).
- **Frontend developers:** Read [Frontend Architecture](FRONTEND_ARCHITECTURE.md) and [API Documentation](API_DOCUMENTATION.md).
- **Backend / Database engineers:** Read [Backend Architecture](BACKEND_ARCHITECTURE.md), [Database Design](DATABASE_DESIGN.md), and [Authentication & Security](AUTHENTICATION_AND_SECURITY.md).
- **Maintainers & Security reviewers:** Read [Known Issues & Recommendations](KNOWN_ISSUES_AND_RECOMMENDATIONS.md) and [Testing & Quality](TESTING_AND_QUALITY.md).
