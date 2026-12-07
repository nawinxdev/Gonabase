-- 004_multi_tenant_organizations.sql
-- GoNaBase Multi-Tenant Organizations, Memberships, Role Permissions, Invitations & Activity History

-- Organizations table
CREATE TABLE IF NOT EXISTS organizations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  slug       TEXT NOT NULL,
  logo_url   TEXT,
  metadata   JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS organizations_slug_lower_uidx
  ON organizations (LOWER(slug));

CREATE INDEX IF NOT EXISTS organizations_created_at_idx
  ON organizations (created_at DESC);

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON organizations;
CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- Organization members table
CREATE TABLE IF NOT EXISTS organization_members (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role            TEXT NOT NULL DEFAULT 'member'
    CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  invited_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS organization_members_user_id_idx
  ON organization_members (user_id);

CREATE INDEX IF NOT EXISTS organization_members_org_role_idx
  ON organization_members (organization_id, role);

DROP TRIGGER IF EXISTS trg_organization_members_updated_at ON organization_members;
CREATE TRIGGER trg_organization_members_updated_at
  BEFORE UPDATE ON organization_members
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- Per-organization customizable role permissions (owner always has all permissions in application logic)
CREATE TABLE IF NOT EXISTS organization_role_permissions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('admin', 'member', 'viewer')),
  permissions     JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, role)
);

DROP TRIGGER IF EXISTS trg_organization_role_permissions_updated_at ON organization_role_permissions;
CREATE TRIGGER trg_organization_role_permissions_updated_at
  BEFORE UPDATE ON organization_role_permissions
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- Organization email invitations (stores SHA-256 hash of raw token only)
CREATE TABLE IF NOT EXISTS organization_invitations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email           TEXT NOT NULL,
  role            TEXT NOT NULL DEFAULT 'member'
    CHECK (role IN ('admin', 'member', 'viewer')),
  token_hash      TEXT NOT NULL UNIQUE,
  status          TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'revoked', 'expired')),
  invited_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  expires_at      TIMESTAMPTZ NOT NULL,
  responded_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- At most one pending invitation per (organization, email)
CREATE UNIQUE INDEX IF NOT EXISTS organization_invitations_pending_uidx
  ON organization_invitations (organization_id, LOWER(email))
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS organization_invitations_email_pending_idx
  ON organization_invitations (LOWER(email), expires_at)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS organization_invitations_org_created_idx
  ON organization_invitations (organization_id, created_at DESC);

-- Organization activity / audit history
CREATE TABLE IF NOT EXISTS organization_activity_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_user_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  action          TEXT NOT NULL,
  target_type     TEXT,
  target_id       TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address      INET,
  user_agent      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS organization_activity_logs_org_created_idx
  ON organization_activity_logs (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS organization_activity_logs_org_action_idx
  ON organization_activity_logs (organization_id, action, created_at DESC);

-- Track active organization context on sessions
ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS active_organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS sessions_active_org_idx
  ON sessions (active_organization_id)
  WHERE active_organization_id IS NOT NULL AND revoked_at IS NULL;
