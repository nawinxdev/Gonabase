# GoNaBase Free-Tier Production Hosting Guide

This guide walks through deploying **GoNaBase** to production using **100% free-tier services**:

1. **Database**: [Neon](https://neon.tech) (Free Tier — 1 GB Postgres, auto-wake, 10 branches)
2. **Transactional Email (SMTP)**: [Brevo](https://www.brevo.com) (300 emails/day free) or [Resend](https://resend.com) (100 emails/day free)
3. **Backend API**: [Render](https://render.com) (Free Web Service) or [Koyeb](https://www.koyeb.com) (Free Eco)
4. **Frontend Web App**: [Vercel](https://vercel.com) (Hobby Free Tier)

---

## Step 1: Database (Neon)

You already have Neon configured and migrations `001`–`005` applied.
- Use the **pooled** connection string from Neon with `?sslmode=verify-full` (or `?sslmode=require`).
- Whenever you add new SQL migrations later, run:
  ```bash
  npm --prefix backend run migrate
  ```

---

## Step 2: Free Transactional SMTP (Gmail App Password, Brevo, or Resend)

`NODE_ENV=production` requires `SMTP_HOST` so verification links, OTP codes, magic links, and organization invitations are delivered by email.

- **Option A — Gmail App Password (No custom domain required, ~500/day free)**:
  1. Enable **2-Step Verification** on your Google Account.
  2. Go to [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords), create an App Password (e.g., `GoNaBase`), and copy the 16-character password (no spaces).
  3. Set:
     - `EMAIL_FROM="GoNaBase <your-email@gmail.com>"`
     - `SMTP_HOST=smtp.gmail.com`
     - `SMTP_PORT=465`
     - `SMTP_SECURE=true`
     - `SMTP_USER=your-email@gmail.com`
     - `SMTP_PASS=<16-char-app-password>`

- **Option B — Brevo (Single-sender verification, 300/day free)**:
  1. Sign up at [brevo.com](https://www.brevo.com) → **SMTP & API** → **SMTP** tab.
  2. Copy:
     - `SMTP_HOST=smtp-relay.brevo.com`
     - `SMTP_PORT=587`
     - `SMTP_SECURE=false`
     - `SMTP_USER=<your-brevo-login-email>`
     - `SMTP_PASS=<your-brevo-smtp-key>`
     - `EMAIL_FROM="GoNaBase <your-verified-sender@example.com>"`

- **Option B — Resend (If you have a custom domain, 100/day free)**:
  - `SMTP_HOST=smtp.resend.com`
  - `SMTP_PORT=465`, `SMTP_SECURE=true`
  - `SMTP_USER=resend`, `SMTP_PASS=<re_your_api_key>`

---

## Step 3: Host the Backend API (Render Free Web Service)

1. Push your repository to **GitHub**.
2. Go to [dashboard.render.com](https://dashboard.render.com) → **New +** → **Web Service** → connect your repo.
3. Configure the service:
   - **Root Directory**: `backend`
   - **Runtime**: `Node` (or `Docker` using `backend/Dockerfile`)
   - **Build Command**: `npm ci --include=dev && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`
   - **Instance Type**: `Free`

   > Why `--include=dev`? Because setting `NODE_ENV=production` in Render causes `npm ci` to skip `devDependencies` (`@types/*` and `typescript`) during the build step unless `--include=dev` is passed.
4. Add these **Environment Variables** in Render:
   ```env
   NODE_ENV=production
   PORT=5000
   TRUST_PROXY=1
   APP_URL=https://<your-backend>.onrender.com
   CLIENT_URL=https://<your-frontend>.vercel.app
   ALLOWED_ORIGINS=https://<your-frontend>.vercel.app
   DATABASE_URL=<your-neon-pooled-connection-string>
   JWT_ACCESS_SECRET=<generate-a-random-64-char-hex-string>
   MFA_ENCRYPTION_KEY=<generate-another-random-64-char-hex-string>
   COOKIE_SECURE=true
   COOKIE_SAME_SITE=none
   EMAIL_FROM=GoNaBase <no-reply@yourdomain.com>
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=<your-smtp-user>
   SMTP_PASS=<your-smtp-password>
   ```
   > Generate strong secrets locally with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

5. Deploy and verify `https://<your-backend>.onrender.com/health` returns `{"status":"ok","database":"connected"}`.

---

## Step 4: Host the Frontend (Vercel Hobby)

1. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
2. Set **Root Directory** to `frontend`.
3. Add the **Environment Variable**:
   ```env
   NEXT_PUBLIC_API_URL=https://<your-backend>.onrender.com
   ```
4. Click **Deploy**.
5. Once Vercel gives you `https://<your-app>.vercel.app`, double-check that `CLIENT_URL` and `ALLOWED_ORIGINS` on Render match that exact `https://` URL (no trailing slash).

---

## Step 5: Optional OAuth Redirect URLs

If you enable Google or GitHub OAuth, add these exact callback URLs in Google Cloud Console / GitHub Developer Settings:
- Google: `https://<your-backend>.onrender.com/api/v1/auth/oauth/google/callback`
- GitHub: `https://<your-backend>.onrender.com/api/v1/auth/oauth/github/callback`
