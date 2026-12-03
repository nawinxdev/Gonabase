export type OAuthProvider = "google" | "github";
export type AuthMethod = "password" | "google" | "github" | "otp" | "magic_link";
export type MfaMethod = "totp" | "recovery_code";
export type LoginHistoryEventType =
  | "login_success"
  | "login_failed"
  | "mfa_challenge"
  | "mfa_success"
  | "mfa_failed"
  | "mfa_recovery_used"
  | "account_locked"
  | "oauth_linked"
  | "oauth_unlinked";
export type LoginHistoryAuthMethod = AuthMethod | MfaMethod;
export type LoginHistoryStatus = "success" | "failed" | "blocked" | "mfa_required";

export interface UserEntity {
  id: string;
  email: string;
  name: string | null;
  password_hash: string | null;
  email_verified: boolean;
  email_verified_at: Date | null;
  mfa_enabled: boolean;
  mfa_secret_encrypted: string | null;
  mfa_enabled_at: Date | null;
  mfa_last_totp_step: number | null;
  created_at: Date;
  updated_at: Date;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  hasPassword: boolean;
  mfaEnabled: boolean;
  mfaEnabledAt: string | null;
  linkedProviders: OAuthProvider[];
  createdAt: string;
  updatedAt: string;
}

export function toPublicUser(
  user: UserEntity,
  linkedProviders: OAuthProvider[] = [],
): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    emailVerified: user.email_verified,
    emailVerifiedAt: user.email_verified_at ? user.email_verified_at.toISOString() : null,
    hasPassword: Boolean(user.password_hash),
    mfaEnabled: user.mfa_enabled,
    mfaEnabledAt: user.mfa_enabled_at ? user.mfa_enabled_at.toISOString() : null,
    linkedProviders,
    createdAt: user.created_at.toISOString(),
    updatedAt: user.updated_at.toISOString(),
  };
}

export interface SessionEntity {
  id: string;
  user_id: string;
  ip_address: string | null;
  user_agent: string | null;
  auth_method: AuthMethod;
  device_name: string | null;
  browser: string | null;
  os: string | null;
  device_type: string | null;
  trusted_device_id: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  last_used_at: Date;
  created_at: Date;
}

export interface PublicSession {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  authMethod: AuthMethod;
  deviceName: string | null;
  browser: string | null;
  os: string | null;
  deviceType: string | null;
  isTrustedDevice: boolean;
  expiresAt: string;
  lastUsedAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface RefreshTokenEntity {
  id: string;
  session_id: string;
  user_id: string;
  token_hash: string;
  replaced_by_token_id: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
}

export type VerificationTokenType =
  | "email_verification"
  | "password_reset"
  | "magic_link"
  | "email_otp";

export interface VerificationTokenEntity {
  id: string;
  user_id: string;
  token_type: VerificationTokenType;
  token_hash: string;
  attempts: number;
  max_attempts: number;
  expires_at: Date;
  used_at: Date | null;
  created_at: Date;
}

export interface OAuthAccountEntity {
  id: string;
  user_id: string;
  provider: OAuthProvider;
  provider_account_id: string;
  provider_email: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface OAuthStateEntity {
  id: string;
  provider: OAuthProvider;
  state_hash: string;
  code_verifier: string;
  nonce: string | null;
  intent: "login" | "link";
  linking_user_id: string | null;
  expires_at: Date;
  used_at: Date | null;
  created_at: Date;
}

export interface OAuthExchangeCodeEntity {
  id: string;
  code_hash: string;
  user_id: string;
  provider: OAuthProvider;
  intent: "login" | "link";
  expires_at: Date;
  used_at: Date | null;
  created_at: Date;
}

export interface MfaRecoveryCodeEntity {
  id: string;
  user_id: string;
  code_hash: string;
  used_at: Date | null;
  created_at: Date;
}

export interface MfaChallengeEntity {
  id: string;
  user_id: string;
  challenge_hash: string;
  auth_method: AuthMethod;
  attempts: number;
  max_attempts: number;
  ip_address: string | null;
  user_agent: string | null;
  expires_at: Date;
  consumed_at: Date | null;
  created_at: Date;
}

export interface TrustedDeviceEntity {
  id: string;
  user_id: string;
  token_hash: string;
  device_name: string;
  browser: string | null;
  os: string | null;
  device_type: string | null;
  ip_address: string | null;
  last_used_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
}

export interface PublicTrustedDevice {
  id: string;
  deviceName: string;
  browser: string | null;
  os: string | null;
  deviceType: string | null;
  ipAddress: string | null;
  lastUsedAt: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface LoginHistoryEntity {
  id: string;
  user_id: string | null;
  email_attempted: string | null;
  event_type: LoginHistoryEventType;
  auth_method: LoginHistoryAuthMethod;
  status: LoginHistoryStatus;
  failure_reason: string | null;
  ip_address: string | null;
  user_agent: string | null;
  browser: string | null;
  os: string | null;
  device_type: string | null;
  session_id: string | null;
  created_at: Date;
}

export interface PublicLoginHistoryItem {
  id: string;
  eventType: LoginHistoryEventType;
  authMethod: LoginHistoryAuthMethod;
  status: LoginHistoryStatus;
  failureReason: string | null;
  ipAddress: string | null;
  browser: string | null;
  os: string | null;
  deviceType: string | null;
  createdAt: string;
}

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  email: string;
  emailVerified: boolean;
  type: "access";
}

export interface AuthContext {
  userId: string;
  sessionId: string;
  email: string;
  emailVerified: boolean;
}

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
  trustedDeviceToken?: string;
}

export type LoginFlowResult =
  | {
      mfaRequired: false;
      accessToken: string;
      refreshToken: string;
      user: PublicUser;
      sessionId: string;
    }
  | {
      mfaRequired: true;
      challengeToken: string;
      methods: MfaMethod[];
    };

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
