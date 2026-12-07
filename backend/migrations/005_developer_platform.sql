-- 005_developer_platform.sql
-- GoNaBase Reusable Auth Platform: Developer Enrollment, Applications, API Keys, Usage Analytics & Auth Event Logs

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_developer BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS developer_company TEXT,
  ADD COLUMN IF NOT EXISTS developer_onboarded_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS users_is_developer_idx
  ON users (is_developer)
  WHERE is_developer = TRUE;

-- Client Applications table
CREATE TABLE IF NOT EXISTS applications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  name            TEXT NOT NULL,
  slug            TEXT NOT NULL,
  environment     TEXT NOT NULL DEFAULT 'development'
    CHECK (environment IN ('development', 'staging', 'production')),
  description     TEXT,
  allowed_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
  redirect_urls   JSONB NOT NULL DEFAULT '[]'::jsonb,
  settings        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS applications_owner_slug_uidx
  ON applications (owner_user_id, LOWER(slug));

CREATE INDEX IF NOT EXISTS applications_owner_created_idx
  ON applications (owner_user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_applications_updated_at ON applications;
CREATE TRIGGER trg_applications_updated_at
  BEFORE UPDATE ON applications
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- Application API Keys (Publishable & Secret; secret keys store SHA-256 hash only)
CREATE TABLE IF NOT EXISTS application_api_keys (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id  UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  name            TEXT NOT NULL,
  key_type        TEXT NOT NULL CHECK (key_type IN ('publishable', 'secret')),
  key_prefix      TEXT NOT NULL,
  key_hash        TEXT NOT NULL UNIQUE,
  publishable_key TEXT,
  scopes          JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_used_at    TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ,
  revoked_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS application_api_keys_app_created_idx
  ON application_api_keys (application_id, created_at DESC);

CREATE INDEX IF NOT EXISTS application_api_keys_active_pub_idx
  ON application_api_keys (publishable_key)
  WHERE publishable_key IS NOT NULL AND revoked_at IS NULL;

-- API Usage Telemetry for Analytics
CREATE TABLE IF NOT EXISTS application_api_usage (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  api_key_id     UUID REFERENCES application_api_keys(id) ON DELETE SET NULL,
  key_type       TEXT CHECK (key_type IN ('publishable', 'secret')),
  method         TEXT NOT NULL,
  endpoint       TEXT NOT NULL,
  status_code    INT NOT NULL,
  latency_ms     INT NOT NULL DEFAULT 0,
  ip_address     INET,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS application_api_usage_app_created_idx
  ON application_api_usage (application_id, created_at DESC);

-- Application-scoped Authentication Event Logs
CREATE TABLE IF NOT EXISTS application_auth_events (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  user_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  email          TEXT,
  event_type     TEXT NOT NULL,
  auth_method    TEXT,
  status         TEXT NOT NULL CHECK (status IN ('success', 'failed', 'blocked')),
  reason         TEXT,
  ip_address     INET,
  user_agent     TEXT,
  metadata       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS application_auth_events_app_created_idx
  ON application_auth_events (application_id, created_at DESC);

CREATE INDEX IF NOT EXISTS application_auth_events_app_filter_idx
  ON application_auth_events (application_id, event_type, status, created_at DESC);
