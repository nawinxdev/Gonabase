-- 002_advanced_auth.sql
-- GoNaBase Advanced Authentication Schema (OAuth, Passwordless, MFA, Trusted Devices, Login History)

-- 1. Extend users table for passwordless/OAuth accounts and TOTP MFA
ALTER TABLE users
  ALTER COLUMN password_hash DROP NOT NULL;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS mfa_secret_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS mfa_enabled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS mfa_last_totp_step BIGINT;

-- 2. Extend verification_tokens for magic_link and email_otp with attempt tracking
ALTER TABLE verification_tokens
  DROP CONSTRAINT IF EXISTS verification_tokens_token_type_check;

ALTER TABLE verification_tokens
  ADD CONSTRAINT verification_tokens_token_type_check
  CHECK (token_type IN ('email_verification', 'password_reset', 'magic_link', 'email_otp'));

ALTER TABLE verification_tokens
  ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_attempts INTEGER NOT NULL DEFAULT 5;

-- 3. OAuth accounts linked to users
CREATE TABLE IF NOT EXISTS oauth_accounts (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider            TEXT NOT NULL CHECK (provider IN ('google', 'github')),
  provider_account_id TEXT NOT NULL,
  provider_email      TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_account_id),
  UNIQUE (user_id, provider)
);

CREATE INDEX IF NOT EXISTS oauth_accounts_user_id_idx
  ON oauth_accounts (user_id);

DROP TRIGGER IF EXISTS trg_oauth_accounts_updated_at ON oauth_accounts;
CREATE TRIGGER trg_oauth_accounts_updated_at
  BEFORE UPDATE ON oauth_accounts
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 4. Ephemeral OAuth PKCE + state records
CREATE TABLE IF NOT EXISTS oauth_states (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider        TEXT NOT NULL CHECK (provider IN ('google', 'github')),
  state_hash      TEXT NOT NULL UNIQUE,
  code_verifier   TEXT NOT NULL,
  nonce           TEXT,
  intent          TEXT NOT NULL DEFAULT 'login' CHECK (intent IN ('login', 'link')),
  linking_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  expires_at      TIMESTAMPTZ NOT NULL,
  used_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS oauth_states_active_idx
  ON oauth_states (state_hash)
  WHERE used_at IS NULL;

-- 5. Short-lived one-time OAuth exchange codes (avoids JWTs in redirect URLs)
CREATE TABLE IF NOT EXISTS oauth_exchange_codes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash  TEXT NOT NULL UNIQUE,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider   TEXT NOT NULL CHECK (provider IN ('google', 'github')),
  intent     TEXT NOT NULL DEFAULT 'login' CHECK (intent IN ('login', 'link')),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS oauth_exchange_codes_active_idx
  ON oauth_exchange_codes (code_hash)
  WHERE used_at IS NULL;

-- 6. Backup recovery codes for MFA
CREATE TABLE IF NOT EXISTS mfa_recovery_codes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS mfa_recovery_codes_active_user_idx
  ON mfa_recovery_codes (user_id)
  WHERE used_at IS NULL;

-- 7. MFA login challenges (issued after valid 1FA when MFA is required)
CREATE TABLE IF NOT EXISTS mfa_challenges (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_hash TEXT NOT NULL UNIQUE,
  auth_method    TEXT NOT NULL CHECK (auth_method IN ('password', 'google', 'github', 'otp', 'magic_link')),
  attempts       INTEGER NOT NULL DEFAULT 0,
  max_attempts   INTEGER NOT NULL DEFAULT 5,
  ip_address     INET,
  user_agent     TEXT,
  expires_at     TIMESTAMPTZ NOT NULL,
  consumed_at    TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS mfa_challenges_active_idx
  ON mfa_challenges (challenge_hash)
  WHERE consumed_at IS NULL;

-- 8. Remembered / trusted devices (30-day MFA bypass)
CREATE TABLE IF NOT EXISTS trusted_devices (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL UNIQUE,
  device_name  TEXT NOT NULL,
  browser      TEXT,
  os           TEXT,
  device_type  TEXT,
  ip_address   INET,
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at   TIMESTAMPTZ NOT NULL,
  revoked_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trusted_devices_active_user_idx
  ON trusted_devices (user_id, expires_at)
  WHERE revoked_at IS NULL;

-- 9. Extend sessions with parsed device metadata, auth method, and optional trusted_device_id
ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS auth_method TEXT NOT NULL DEFAULT 'password'
    CHECK (auth_method IN ('password', 'google', 'github', 'otp', 'magic_link')),
  ADD COLUMN IF NOT EXISTS device_name TEXT,
  ADD COLUMN IF NOT EXISTS browser TEXT,
  ADD COLUMN IF NOT EXISTS os TEXT,
  ADD COLUMN IF NOT EXISTS device_type TEXT,
  ADD COLUMN IF NOT EXISTS trusted_device_id UUID REFERENCES trusted_devices(id) ON DELETE SET NULL;

-- 10. Append-only login & security audit history
CREATE TABLE IF NOT EXISTS login_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID REFERENCES users(id) ON DELETE CASCADE,
  email_attempted TEXT,
  event_type      TEXT NOT NULL CHECK (
    event_type IN (
      'login_success',
      'login_failed',
      'mfa_challenge',
      'mfa_success',
      'mfa_failed',
      'mfa_recovery_used',
      'account_locked',
      'oauth_linked',
      'oauth_unlinked'
    )
  ),
  auth_method     TEXT NOT NULL CHECK (
    auth_method IN ('password', 'google', 'github', 'otp', 'magic_link', 'totp', 'recovery_code')
  ),
  status          TEXT NOT NULL CHECK (status IN ('success', 'failed', 'blocked', 'mfa_required')),
  failure_reason  TEXT,
  ip_address      INET,
  user_agent      TEXT,
  browser         TEXT,
  os              TEXT,
  device_type     TEXT,
  session_id      UUID REFERENCES sessions(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS login_history_user_created_idx
  ON login_history (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;
