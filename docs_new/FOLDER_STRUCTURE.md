# 5. Folder Structure

## Root Directory (`N:\Projects\GoNa_Base`)

```text
GoNa_Base/
├── backend/              # Express 4 + TypeScript + PostgreSQL API server
├── frontend/             # Next.js 16 + React 19 + Tailwind v4 web application
├── docs/                 # Previous architecture & planning documents
├── docs_new/             # Complete audited technical documentation (17 files)
├── videos/               # Local walkthrough video asset (gonabase-full-walkthrough.mp4)
├── docker-compose.yml    # PostgreSQL 16 + Adminer local containers
└── README.md             # Root project overview & documentation index
```

---

## Backend Directory (`backend/`)

```text
backend/
├── migrations/
│   ├── 001_init_auth.sql                  # users, sessions, refresh_tokens, verification_tokens
│   ├── 002_advanced_auth.sql              # oauth_*, mfa_*, trusted_devices, login_history
│   ├── 003_identity_management.sql        # user roles/status/profile/metadata, email_change token
│   ├── 004_multi_tenant_organizations.sql # organizations, members, role_permissions, invitations, logs
│   └── 005_developer_platform.sql         # developer flags, applications, api_keys, usage, auth_events
├── src/
│   ├── config/
│   │   ├── database.ts                    # pg Pool, SSL detection, withTransaction, healthCheck
│   │   └── env.ts                         # Zod env validation & production safety guards
│   ├── controllers/                       # HTTP layer (10 controllers)
│   │   ├── admin.controller.ts
│   │   ├── auth.controller.ts
│   │   ├── developer.controller.ts
│   │   ├── device.controller.ts
│   │   ├── mfa.controller.ts
│   │   ├── oauth.controller.ts
│   │   ├── organization.controller.ts
│   │   ├── passwordless.controller.ts
│   │   ├── session.controller.ts
│   │   └── user.controller.ts
│   ├── db/
│   │   ├── migrate.ts                     # CLI migration runner (npm run migrate)
│   │   └── promote-admin.ts               # CLI admin promotion script (npm run promote-admin)
│   ├── middleware/
│   │   ├── auth.middleware.ts             # authenticate, optionalAuthenticate, requireVerifiedEmail, requireAdmin
│   │   ├── csrf.middleware.ts             # requireCsrfHeader (X-Requested-With + Origin)
│   │   ├── developer.middleware.ts        # requireDeveloper, createAppKeyMiddleware
│   │   ├── error-handler.middleware.ts    # Global Express error formatter
│   │   ├── organization.middleware.ts     # requireOrgMember, requireOrgPermission
│   │   ├── rate-limit.middleware.ts       # Tiered express-rate-limit instances
│   │   ├── request-logger.middleware.ts   # Pino HTTP request/response logger
│   │   └── validate.middleware.ts         # Zod body/query/params validator
│   ├── repositories/                      # Parameterized SQL data access (10 repositories)
│   ├── routes/                            # Express routers mounted under /api/v1
│   ├── schemas/                           # Zod request validation schemas (5 files)
│   ├── services/                          # Business logic & external integrations (15 services)
│   ├── types/
│   │   └── auth.types.ts                  # Entities, DTOs, Express.Request augmentation
│   ├── utils/
│   │   ├── cookies.ts                     # HttpOnly cookie helpers (refresh & trusted device)
│   │   ├── crypto.ts                      # Argon2id, SHA-256, AES-256-GCM, PKCE, OTP, recovery codes
│   │   ├── device.ts                      # ua-parser-js wrapper
│   │   ├── errors.ts                      # AppError class hierarchy
│   │   ├── logger.ts                      # Pino logger config
│   │   └── response.ts                    # ApiResponse envelope helpers
│   ├── app.ts                             # Express app factory (createApp)
│   ├── di-container.ts                    # Composition root (createContainer)
│   └── server.ts                          # HTTP listener & graceful shutdown
├── tests/
│   ├── helpers/in-memory-stores.ts        # In-memory repository implementations & MockEmailService
│   ├── unit/                              # crypto.test.ts, device.test.ts, schemas.test.ts
│   └── integration/                       # Supertest route suites (5 files)
├── .env.example                           # Backend environment template
├── Dockerfile                             # Multi-stage Node 22 Alpine production image
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

---

## Frontend Directory (`frontend/`)

```text
frontend/
├── app/
│   ├── (auth)/                            # Public / auth flow pages
│   │   ├── developer/register/page.tsx
│   │   ├── forgot-password/page.tsx
│   │   ├── login/page.tsx
│   │   ├── magic-link/page.tsx
│   │   ├── oauth/callback/page.tsx
│   │   ├── register/page.tsx
│   │   ├── reset-password/page.tsx
│   │   └── verify-email/page.tsx
│   ├── admin/users/page.tsx               # Global admin user management
│   ├── dashboard/page.tsx                 # Authenticated workspace home
│   ├── developer/apps/
│   │   ├── page.tsx                       # Developer enrollment & app list
│   │   └── [appId]/page.tsx               # App console (keys, domains, redirects, analytics, events)
│   ├── devices/page.tsx                   # Active sessions management
│   ├── history/page.tsx                   # Personal login history
│   ├── invitations/accept/page.tsx        # Org invitation preview & accept/reject
│   ├── org/
│   │   ├── activity/page.tsx              # Tenant audit logs
│   │   ├── members/page.tsx               # Tenant members & invitations
│   │   ├── permissions/page.tsx           # Role permission matrix editor
│   │   └── settings/page.tsx              # Tenant settings & ownership transfer
│   ├── profile/page.tsx                   # Profile, avatar, email/password, OAuth links, delete account
│   ├── security/page.tsx                  # TOTP MFA, recovery codes, trusted devices
│   ├── globals.css                        # Tailwind v4 theme tokens, blue cursor, loader animation
│   ├── layout.tsx                         # Root layout (Geist fonts + AppProviders)
│   ├── loading.tsx                        # Global route loading fallback (LoaderScreen)
│   └── page.tsx                           # Public landing page
├── components/
│   ├── auth/                              # AuthShell, MfaChallengeCard, OAuthButtons, PasswordInput, guards
│   ├── dashboard/                         # WorkspaceShell, AccountTab, SecurityMfaTab, DevicesTab, etc.
│   ├── landing/                           # LandingPreview, LandingVideoShowcase
│   ├── organizations/                     # OrgSwitcher, CreateOrgDialog, InviteMemberDialog, NoOrgEmptyState
│   ├── providers/app-providers.tsx        # ThemeProvider + QueryClientProvider + AuthProvider + Toaster
│   ├── theme-provider.tsx                 # next-themes + "d" keyboard shortcut
│   └── ui/                                # shadcn/ui primitives + LoaderScreen + CustomCursor
├── context/auth-context.tsx               # AuthProvider & useAuth() hook
├── hooks/                                 # React Query hooks (auth, organization, developer, mobile)
├── lib/
│   ├── api.ts                             # Axios instance, memory JWT, multi-tab refresh, API namespaces
│   └── utils.ts                           # cn() Tailwind class helper
├── schemas/auth.schemas.ts                # Frontend Zod form validation schemas
├── types/auth.ts                          # Shared TypeScript API/domain interfaces
├── .env.example                           # NEXT_PUBLIC_API_URL template
├── next.config.ts                         # Security headers (CSP, X-Frame-Options, etc.)
└── package.json
```
