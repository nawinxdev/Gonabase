export type OAuthProvider = "google" | "github";
export type AuthMethod = "password" | "google" | "github" | "otp" | "magic_link";
export type MfaMethod = "totp" | "recovery_code";
export type UserRole = "user" | "admin";
export type UserStatus = "active" | "suspended";
export type MetadataValue = string | number | boolean | null;
export type MetadataMap = Record<string, MetadataValue>;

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
  role: UserRole;
  status: UserStatus;
  suspended_at: Date | null;
  suspended_reason: string | null;
  avatar_url: string | null;
  bio: string | null;
  phone: string | null;
  location: string | null;
  pending_email: string | null;
  public_metadata: MetadataMap;
  private_metadata: MetadataMap;
  is_developer?: boolean;
  developer_company?: string | null;
  developer_onboarded_at?: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  status: UserStatus;
  suspendedAt: string | null;
  suspendedReason: string | null;
  avatarUrl: string | null;
  bio: string | null;
  phone: string | null;
  location: string | null;
  pendingEmail: string | null;
  publicMetadata: MetadataMap;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  hasPassword: boolean;
  mfaEnabled: boolean;
  mfaEnabledAt: string | null;
  linkedProviders: OAuthProvider[];
  isDeveloper: boolean;
  developerCompany: string | null;
  developerOnboardedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUser extends PublicUser {
  privateMetadata: MetadataMap;
}

export function toPublicUser(
  user: UserEntity,
  linkedProviders: OAuthProvider[] = [],
): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role ?? "user",
    status: user.status ?? "active",
    suspendedAt: user.suspended_at ? user.suspended_at.toISOString() : null,
    suspendedReason: user.suspended_reason ?? null,
    avatarUrl: user.avatar_url ?? null,
    bio: user.bio ?? null,
    phone: user.phone ?? null,
    location: user.location ?? null,
    pendingEmail: user.pending_email ?? null,
    publicMetadata: user.public_metadata ?? {},
    emailVerified: user.email_verified,
    emailVerifiedAt: user.email_verified_at ? user.email_verified_at.toISOString() : null,
    hasPassword: Boolean(user.password_hash),
    mfaEnabled: user.mfa_enabled,
    mfaEnabledAt: user.mfa_enabled_at ? user.mfa_enabled_at.toISOString() : null,
    linkedProviders,
    isDeveloper: Boolean(user.is_developer),
    developerCompany: user.developer_company ?? null,
    developerOnboardedAt: user.developer_onboarded_at
      ? user.developer_onboarded_at.toISOString()
      : null,
    createdAt: user.created_at.toISOString(),
    updatedAt: user.updated_at.toISOString(),
  };
}

export function toAdminUser(
  user: UserEntity,
  linkedProviders: OAuthProvider[] = [],
): AdminUser {
  return {
    ...toPublicUser(user, linkedProviders),
    privateMetadata: user.private_metadata ?? {},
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
  active_organization_id: string | null;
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
  | "email_otp"
  | "email_change";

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
  role: UserRole;
  orgId?: string | null;
  orgRole?: OrgRole | null;
  type: "access";
}

export interface AuthContext {
  userId: string;
  sessionId: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  orgId?: string | null;
  orgRole?: OrgRole | null;
}

export type OrgRole = "owner" | "admin" | "member" | "viewer";
export type ConfigurableOrgRole = Exclude<OrgRole, "owner">;

export const ALL_ORG_PERMISSIONS = [
  "org:read",
  "org:update",
  "org:delete",
  "org:members:read",
  "org:members:invite",
  "org:members:remove",
  "org:roles:assign",
  "org:permissions:manage",
  "org:owner:transfer",
  "org:activity:read",
] as const;

export type OrgPermission = (typeof ALL_ORG_PERMISSIONS)[number];

export const DEFAULT_ORG_ROLE_PERMISSIONS: Record<OrgRole, OrgPermission[]> = {
  owner: [...ALL_ORG_PERMISSIONS],
  admin: [
    "org:read",
    "org:update",
    "org:members:read",
    "org:members:invite",
    "org:members:remove",
    "org:roles:assign",
    "org:activity:read",
  ],
  member: ["org:read", "org:members:read", "org:activity:read"],
  viewer: ["org:read", "org:members:read"],
};

export interface OrganizationEntity {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  metadata: MetadataMap;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface PublicOrganization {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  metadata: MetadataMap;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMemberEntity {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrgRole;
  invited_by: string | null;
  joined_at: Date;
  updated_at: Date;
}

export interface OrganizationMemberWithUser extends OrganizationMemberEntity {
  user_email: string;
  user_name: string | null;
  user_avatar_url: string | null;
  user_status: UserStatus;
}

export interface PublicOrganizationMember {
  id: string;
  organizationId: string;
  userId: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  status: UserStatus;
  role: OrgRole;
  invitedBy: string | null;
  joinedAt: string;
  updatedAt: string;
}

export interface UserOrganizationSummary {
  organization: PublicOrganization;
  role: OrgRole;
  permissions: OrgPermission[];
  joinedAt: string;
  memberCount: number;
}

export type OrganizationInvitationStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "revoked"
  | "expired";

export interface OrganizationInvitationEntity {
  id: string;
  organization_id: string;
  email: string;
  role: ConfigurableOrgRole;
  token_hash: string;
  status: OrganizationInvitationStatus;
  invited_by: string | null;
  expires_at: Date;
  responded_at: Date | null;
  created_at: Date;
}

export interface OrganizationInvitationWithDetails extends OrganizationInvitationEntity {
  organization_name: string;
  organization_slug: string;
  organization_logo_url: string | null;
  inviter_name: string | null;
  inviter_email: string | null;
}

export interface PublicOrganizationInvitation {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  organizationLogoUrl: string | null;
  email: string;
  role: ConfigurableOrgRole;
  status: OrganizationInvitationStatus;
  inviterName: string | null;
  inviterEmail: string | null;
  expiresAt: string;
  respondedAt: string | null;
  createdAt: string;
}

export type OrganizationActivityAction =
  | "org.created"
  | "org.updated"
  | "org.deleted"
  | "member.invited"
  | "invitation.resent"
  | "invitation.revoked"
  | "invitation.accepted"
  | "invitation.rejected"
  | "member.role_updated"
  | "member.removed"
  | "member.left"
  | "owner.transferred"
  | "permissions.updated";

export interface OrganizationActivityLogEntity {
  id: string;
  organization_id: string;
  actor_user_id: string | null;
  action: OrganizationActivityAction;
  target_type: string | null;
  target_id: string | null;
  metadata: MetadataMap;
  ip_address: string | null;
  user_agent: string | null;
  created_at: Date;
}

export interface OrganizationActivityLogWithActor extends OrganizationActivityLogEntity {
  actor_email: string | null;
  actor_name: string | null;
}

export interface PublicOrganizationActivityLog {
  id: string;
  organizationId: string;
  actorUserId: string | null;
  actorEmail: string | null;
  actorName: string | null;
  action: OrganizationActivityAction;
  targetType: string | null;
  targetId: string | null;
  metadata: MetadataMap;
  ipAddress: string | null;
  createdAt: string;
}

export interface OrgContext {
  organization: OrganizationEntity;
  membership: OrganizationMemberEntity;
  role: OrgRole;
  permissions: OrgPermission[];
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

export type AppEnvironment = "development" | "staging" | "production";
export type ApiKeyType = "publishable" | "secret";

export const ALL_API_KEY_SCOPES = [
  "auth:read",
  "auth:write",
  "users:read",
  "users:write",
  "sessions:read",
  "sessions:revoke",
  "analytics:read",
] as const;

export type ApiKeyScope = (typeof ALL_API_KEY_SCOPES)[number];

export interface ApplicationSettings {
  allowPasswordLogin: boolean;
  allowOAuth: boolean;
  allowPasswordless: boolean;
  requireEmailVerification: boolean;
  requireMfa: boolean;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  webhookUrl: string | null;
}

export const DEFAULT_APPLICATION_SETTINGS: ApplicationSettings = {
  allowPasswordLogin: true,
  allowOAuth: true,
  allowPasswordless: true,
  requireEmailVerification: true,
  requireMfa: false,
  accessTokenTtlSeconds: 900,
  refreshTokenTtlDays: 7,
  webhookUrl: null,
};

export interface ApplicationEntity {
  id: string;
  owner_user_id: string;
  organization_id: string | null;
  name: string;
  slug: string;
  environment: AppEnvironment;
  description: string | null;
  allowed_domains: string[];
  redirect_urls: string[];
  settings: ApplicationSettings;
  created_at: Date;
  updated_at: Date;
}

export interface PublicApplication {
  id: string;
  ownerUserId: string;
  organizationId: string | null;
  name: string;
  slug: string;
  environment: AppEnvironment;
  description: string | null;
  allowedDomains: string[];
  redirectUrls: string[];
  settings: ApplicationSettings;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationApiKeyEntity {
  id: string;
  application_id: string;
  created_by: string | null;
  name: string;
  key_type: ApiKeyType;
  key_prefix: string;
  key_hash: string;
  publishable_key: string | null;
  scopes: ApiKeyScope[];
  last_used_at: Date | null;
  expires_at: Date | null;
  revoked_at: Date | null;
  created_at: Date;
}

export interface PublicApplicationApiKey {
  id: string;
  applicationId: string;
  name: string;
  keyType: ApiKeyType;
  keyPrefix: string;
  publishableKey: string | null;
  scopes: ApiKeyScope[];
  status: "active" | "revoked" | "expired";
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface ApplicationUsageAnalytics {
  range: "24h" | "7d" | "30d";
  totalRequests: number;
  successCount: number;
  clientErrorCount: number;
  serverErrorCount: number;
  errorRate: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  publishableRequests: number;
  secretRequests: number;
  buckets: Array<{
    bucket: string;
    total: number;
    errors: number;
  }>;
  topEndpoints: Array<{
    endpoint: string;
    method: string;
    count: number;
    avgLatencyMs: number;
  }>;
}

export type AppAuthEventStatus = "success" | "failed" | "blocked";

export interface ApplicationAuthEventEntity {
  id: string;
  application_id: string;
  user_id: string | null;
  email: string | null;
  event_type: string;
  auth_method: string | null;
  status: AppAuthEventStatus;
  reason: string | null;
  ip_address: string | null;
  user_agent: string | null;
  metadata: MetadataMap;
  created_at: Date;
}

export interface PublicApplicationAuthEvent {
  id: string;
  applicationId: string;
  userId: string | null;
  email: string | null;
  eventType: string;
  authMethod: string | null;
  status: AppAuthEventStatus;
  reason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: MetadataMap;
  createdAt: string;
}

export interface AppContext {
  application: ApplicationEntity;
  apiKey: ApplicationApiKeyEntity;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      orgContext?: OrgContext;
      appContext?: AppContext;
    }
  }
}
