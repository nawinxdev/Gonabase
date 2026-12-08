# 15. Deployment & Configuration

## Local Infrastructure (`docker-compose.yml`)

| Service | Image | Port | Purpose |
|---|---|---|---|
| `postgres` (`gonabase-postgres`) | `postgres:16-alpine` | `127.0.0.1:5432` | Primary relational database (healthchecked via `pg_isready`) |
| `adminer` (`gonabase-adminer`) | `adminer` | `127.0.0.1:8080` | Web UI for inspecting PostgreSQL tables |

> **Note:** `docker-compose.yml` runs only Postgres and Adminer. The Node.js backend and Next.js frontend run separately (or via `backend/Dockerfile` in production).

---

## Backend Production Docker Image (`backend/Dockerfile`)

Multi-stage `node:22-alpine` build:
1. **`builder` stage:** Runs `npm ci` and `npm run build` (`tsc` -> `dist/`).
2. **`runner` stage:** Sets `NODE_ENV=production`, installs production-only dependencies (`npm ci --omit=dev`), copies `dist/` and `migrations/`, runs as non-root `USER node`, exposes port `5000`, includes a Node `fetch('http://127.0.0.1:' + (PORT || 5000) + '/health')` `HEALTHCHECK`, and starts with `node dist/server.js`.

---

## Environment Variables

### Backend (`backend/.env` — see `backend/.env.example`)
- **Core:** `NODE_ENV`, `PORT` (`5000`), `APP_URL`, `CLIENT_URL`, `ALLOWED_ORIGINS`, `LOG_LEVEL`, `TRUST_PROXY`, `ADMIN_EMAILS`.
- **Database:** `DATABASE_URL`, `DB_POOL_MAX` (`20`). *(SSL is auto-enabled in `backend/src/config/database.ts` for non-local hosts or `sslmode=require`.)*
- **Security & TTLs:** `JWT_ACCESS_SECRET` (min 32 chars), `JWT_ACCESS_EXPIRES_IN` (`15m`), `REFRESH_TOKEN_TTL_DAYS` (`7`), `EMAIL_VERIFICATION_TTL_HOURS` (`24`), `PASSWORD_RESET_TTL_HOURS` (`1`), `OTP_TTL_MINUTES` (`10`), `MAGIC_LINK_TTL_MINUTES` (`15`), `MFA_CHALLENGE_TTL_MINUTES` (`5`), `TRUSTED_DEVICE_TTL_DAYS` (`30`), `ORG_INVITATION_TTL_HOURS` (`72` — *note: present in `env.ts`, missing from `.env.example`*), `MFA_ENCRYPTION_KEY` (min 32 chars).
- **OAuth:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI`.
- **Cookies:** `COOKIE_SECURE`, `COOKIE_SAME_SITE` (auto-resolves to `"none"` in production when `APP_URL` and `CLIENT_URL` origins differ), `COOKIE_DOMAIN`, `REFRESH_COOKIE_NAME`, `TRUSTED_DEVICE_COOKIE_NAME`.
- **Email:** `EMAIL_FROM`, `BREVO_API_KEY`, `RESEND_API_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`.
- **Avatar Storage:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER` (`gonabase/avatars`).

### Frontend (`frontend/.env.local` — see `frontend/.env.example`)
- `NEXT_PUBLIC_API_URL` (e.g., `http://localhost:5000` locally, or your deployed backend URL).
- Optional: `NEXT_PUBLIC_LANDING_VIDEO_URL` (if hosting the landing walkthrough video externally, e.g., on Cloudinary, instead of `public/videos/demo.mp4`).

---

## Production Deployment Checklist

1. Generate strong 32+ char random secrets for `JWT_ACCESS_SECRET` and `MFA_ENCRYPTION_KEY` (do **not** include `"dev-only"`).
2. Set `DATABASE_URL` to your managed PostgreSQL instance and run `npm run migrate` (`tsx src/db/migrate.ts`).
3. Configure at least one email provider (`BREVO_API_KEY`, `RESEND_API_KEY`, or `SMTP_HOST`).
4. Set `APP_URL`, `CLIENT_URL`, `ALLOWED_ORIGINS`, and `NEXT_PUBLIC_API_URL` to your HTTPS production domains.
5. Set `COOKIE_SECURE=true` and `TRUST_PROXY=1` (when behind a reverse proxy/load balancer like Render, Fly.io, or Nginx) so `express-rate-limit` reads real client IPs and `HttpOnly` cookies are sent over HTTPS.
6. Optionally configure `CLOUDINARY_*` for avatar uploads and `GOOGLE_*` / `GITHUB_*` OAuth credentials.
