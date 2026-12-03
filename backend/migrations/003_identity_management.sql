-- 003_identity_management.sql
-- GoNaBase Identity & User Management Schema (Profiles, Avatars, Metadata, Roles, Suspension)

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user'
    CHECK (role IN ('user', 'admin')),
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended')),
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspended_reason TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS location TEXT,
  ADD COLUMN IF NOT EXISTS pending_email TEXT,
  ADD COLUMN IF NOT EXISTS public_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS private_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Support email_change verification tokens
ALTER TABLE verification_tokens
  DROP CONSTRAINT IF EXISTS verification_tokens_token_type_check;

ALTER TABLE verification_tokens
  ADD CONSTRAINT verification_tokens_token_type_check
  CHECK (
    token_type IN (
      'email_verification',
      'password_reset',
      'magic_link',
      'email_otp',
      'email_change'
    )
  );

-- Indexes for admin user search & filtering
CREATE INDEX IF NOT EXISTS users_role_status_created_idx
  ON users (role, status, created_at DESC);

CREATE INDEX IF NOT EXISTS users_created_at_idx
  ON users (created_at DESC);
