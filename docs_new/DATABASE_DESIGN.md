# 8. Database Design

GoNaBase uses **PostgreSQL 16** with **20 tables** managed across **5 sequential SQL migrations** (`backend/migrations/001`–`005`) executed by `backend/src/db/migrate.ts` (tracked in `schema_migrations`).

Instead of PostgreSQL `CREATE TYPE ... AS ENUM`, all enum columns use `TEXT` with `CHECK (...)` constraints, making future migrations simpler.

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ sessions : has
    users ||--o{ refresh_tokens : owns
    users ||--o{ verification_tokens : receives
    users ||--o{ oauth_accounts : links
    users ||--o{ oauth_states : initiates
    users ||--o{ oauth_exchange_codes : exchanges
    users ||--o{ mfa_recovery_codes : stores
    users ||--o{ mfa_challenges : answers
    users ||--o{ trusted_devices : trusts
    users ||--o{ login_history : logs
    users ||--o{ organization_members : belongs_to
    users ||--o{ applications : owns

    sessions ||--o{ refresh_tokens : contains
    trusted_devices ||--o{ sessions : backs
    organizations ||--o{ sessions : active_in

    organizations ||--o{ organization_members : has
    organizations ||--o{ organization_role_permissions : defines
    organizations ||--o{ organization_invitations : sends
    organizations ||--o{ organization_activity_logs : records
    organizations ||--o{ applications : scopes

    applications ||--o{ application_api_keys : issues
    applications ||--o{ application_api_usage : tracks
    applications ||--o{ application_auth_events : logs
    application_api_keys ||--o{ application_api_usage : used_in
```

---

## Tables by Migration

### Migration `001_init_auth.sql` (+ `002`, `003`, `005` extensions)
- **`users`**: Core user identity (`id` UUID PK, `email`, `name`, `password_hash`, `email_verified`, `email_verified_at`), MFA columns (`mfa_enabled`, `mfa_secret_encrypted`, `mfa_enabled_at`, `mfa_last_totp_step`), identity/admin columns (`role` `'user'|'admin'`, `status` `'active'|'suspended'`, `suspended_at`, `suspended_reason`, `avatar_url`, `bio`, `phone`, `location`, `pending_email`, `public_metadata` JSONB, `private_metadata` JSONB), and developer columns (`is_developer`, `developer_company`, `developer_onboarded_at`).
  - Unique case-insensitive email index: `users_email_lower_uidx ON users (LOWER(email))`.
- **`sessions`**: Active login sessions (`id`, `user_id`, `ip_address` INET, `user_agent`, `expires_at`, `revoked_at`, `last_used_at`, `auth_method`, `device_name`, `browser`, `os`, `device_type`, `trusted_device_id`, `active_organization_id`).
- **`refresh_tokens`**: Rotating refresh token hashes (`id`, `session_id`, `user_id`, `token_hash` UNIQUE, `replaced_by_token_id` self-FK, `expires_at`, `revoked_at`).
- **`verification_tokens`**: Single-use hashed tokens (`email_verification`, `password_reset`, `magic_link`, `email_otp`, `email_change`) with `attempts` and `max_attempts`.

### Migration `002_advanced_auth.sql`
- **`oauth_accounts`**: Linked Google/GitHub identities (`UNIQUE (provider, provider_account_id)` and `UNIQUE (user_id, provider)`).
- **`oauth_states`**: Ephemeral PKCE state/verifier storage (`state_hash` UNIQUE, `code_verifier`, `nonce`, `intent` `'login'|'link'`, `linking_user_id`).
- **`oauth_exchange_codes`**: 60-second single-use codes (`code_hash` UNIQUE) exchanged by the frontend after OAuth callback.
- **`mfa_recovery_codes`**: Hashed 8-char backup codes (`used_at` nullable).
- **`mfa_challenges`**: Short-lived MFA login challenges (`challenge_hash` UNIQUE, `attempts`, `max_attempts`, `consumed_at`).
- **`trusted_devices`**: 30-day MFA-bypass device tokens (`token_hash` UNIQUE, parsed browser/OS/device metadata, `revoked_at`).
- **`login_history`**: Security audit log (`event_type`, `auth_method`, `status` `'success'|'failed'|'blocked'|'mfa_required'`, `failure_reason`, `ip_address`, `session_id`).

### Migration `004_multi_tenant_organizations.sql`
- **`organizations`**: Tenants (`id`, `name`, `slug` with `organizations_slug_lower_uidx` UNIQUE, `logo_url`, `metadata` JSONB, `created_by`).
- **`organization_members`**: Membership & role (`owner`|`admin`|`member`|`viewer`, `UNIQUE (organization_id, user_id)`).
- **`organization_role_permissions`**: Per-org customizable permission arrays (`JSONB`) for `admin`, `member`, and `viewer` (`UNIQUE (organization_id, role)`).
- **`organization_invitations`**: Email invitations (`token_hash` UNIQUE, `status` `'pending'|'accepted'|'rejected'|'revoked'|'expired'`, partial unique index on `(organization_id, LOWER(email)) WHERE status = 'pending'`).
- **`organization_activity_logs`**: Tenant audit trail (`actor_user_id`, `action`, `target_type`, `target_id`, `metadata` JSONB).

### Migration `005_developer_platform.sql`
- **`applications`**: Registered client apps (`owner_user_id`, `organization_id`, `name`, `slug` unique per owner, `environment` `'development'|'staging'|'production'`, `allowed_domains` JSONB, `redirect_urls` JSONB, `settings` JSONB).
- **`application_api_keys`**: Publishable (`pk_*`) and secret (`sk_*`) keys (`key_type`, `key_prefix`, `key_hash` UNIQUE, `publishable_key` stored only for publishable keys, `scopes` JSONB, `last_used_at`, `expires_at`, `revoked_at`).
- **`application_api_usage`**: SDK request telemetry (`api_key_id`, `method`, `endpoint`, `status_code`, `latency_ms`, `ip_address`).
- **`application_auth_events`**: Per-app auth event logs (`event_type`, `auth_method`, `status` `'success'|'failed'|'blocked'`, `reason`, `metadata` JSONB).

---

## Triggers & Indexing Strategy

- **`set_updated_at()` trigger function:** Automatically updates `updated_at = NOW()` on `BEFORE UPDATE` for `users`, `oauth_accounts`, `organizations`, `organization_members`, `organization_role_permissions`, and `applications`.
- **Partial Indexes:** Heavily used on active/unrevoked/unconsumed rows (e.g., `WHERE revoked_at IS NULL`, `WHERE used_at IS NULL`, `WHERE status = 'pending'`) to keep hot-path lookups small and fast.
