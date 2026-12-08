# GoNaBase

**GoNaBase** is a full-stack, PostgreSQL-backed **Authentication, Multi-Tenant Organization, and Developer Platform**. It provides a complete identity backend (Express + TypeScript + PostgreSQL) and a modern workspace console (Next.js 16 + React 19 + Tailwind CSS v4 + shadcn/ui).

---

## Documentation (`docs_new/`)

Start with **Project Overview** if you are new to the codebase, then follow the architecture, database, API, and code walkthrough guides.

| # | Document | Focus |
|---|---|---|
| 1 | [Project Overview](docs_new/PROJECT_OVERVIEW.md) | What GoNaBase is, who it is for, core capabilities, and quick start |
| 2 | [Requirements & Features](docs_new/REQUIREMENTS_AND_FEATURES.md) | Functional & non-functional requirements and verified feature inventory |
| 3 | [Technology Stack](docs_new/TECHNOLOGY_STACK.md) | Every library/framework used, why it was chosen, trade-offs, and code examples |
| 4 | [System Architecture](docs_new/SYSTEM_ARCHITECTURE.md) | High-level architecture, layer separation, request lifecycle, and Mermaid diagrams |
| 5 | [Folder Structure](docs_new/FOLDER_STRUCTURE.md) | Complete directory map for root, `backend/`, and `frontend/` |
| 6 | [Frontend Architecture](docs_new/FRONTEND_ARCHITECTURE.md) | Next.js App Router, providers, token refresh, React Query, forms, and UI components |
| 7 | [Backend Architecture](docs_new/BACKEND_ARCHITECTURE.md) | Express app, DI container, middleware pipeline, controllers, services, and repositories |
| 8 | [Database Design](docs_new/DATABASE_DESIGN.md) | PostgreSQL schema (20 tables across 5 migrations), ER diagram, indexes, and triggers |
| 9 | [API Documentation](docs_new/API_DOCUMENTATION.md) | Full REST API reference (`/health`, `/api/v1/*`, `/api/v1/sdk/v1/*`) |
| 10 | [Authentication & Security](docs_new/AUTHENTICATION_AND_SECURITY.md) | Argon2id, JWT, rotating refresh cookies, OAuth PKCE, OTP/Magic Link, TOTP MFA, RBAC |
| 11 | [Business Logic & Workflows](docs_new/BUSINESS_LOGIC_AND_WORKFLOWS.md) | End-to-end execution traces and sequence diagrams for key user flows |
| 12 | [System Design Concepts](docs_new/SYSTEM_DESIGN_CONCEPTS.md) | Real-world patterns implemented (DI, token rotation, replay detection, RBAC, pooling) |
| 13 | [Code Walkthrough](docs_new/CODE_WALKTHROUGH.md) | Execution-order walkthrough of critical backend and frontend files |
| 14 | [Validation & Error Handling](docs_new/VALIDATION_AND_ERROR_HANDLING.md) | Zod schemas, `AppError` hierarchy, `errorHandler`, and client-side `ApiClientError` |
| 15 | [Deployment & Configuration](docs_new/DEPLOYMENT_AND_CONFIGURATION.md) | Docker, PostgreSQL setup, environment variables, and production checklists |
| 16 | [Testing & Quality](docs_new/TESTING_AND_QUALITY.md) | Vitest unit/integration suites, in-memory test stores, TypeScript, and ESLint |
| 17 | [Known Issues & Recommendations](docs_new/KNOWN_ISSUES_AND_RECOMMENDATIONS.md) | Verified security findings, gaps, incomplete features, and improvement roadmap |

---

## Quick Local Run

```bash
# 1. Start PostgreSQL and Adminer
docker compose up -d

# 2. Backend (port 5000)
cd backend
cp .env.example .env
npm install
npm run migrate
npm run dev

# 3. Frontend (port 3000)
cd ../frontend
cp .env.example .env.local
npm install
npm run dev
```
