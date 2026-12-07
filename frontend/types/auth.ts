export type OAuthProvider = "google" | "github"
export type AuthMethod = "password" | "google" | "github" | "otp" | "magic_link"
export type MfaMethod = "totp" | "recovery_code"
export type UserRole = "user" | "admin"
export type UserStatus = "active" | "suspended"
export type MetadataValue = string | number | boolean | null
export type MetadataMap = Record<string, MetadataValue>

export type LoginHistoryStatus = "success" | "failed" | "blocked" | "mfa_required"
export type LoginHistoryEventType =
  | "login_success"
  | "login_failed"
  | "mfa_challenge"
  | "mfa_success"
  | "mfa_failed"
  | "mfa_recovery_used"
  | "account_locked"
  | "oauth_linked"
  | "oauth_unlinked"

export interface FieldError {
  field: string
  message: string
}

export interface ApiSuccessResponse<T> {
  status: "success"
  message?: string
  data: T
}

export interface ApiErrorResponse {
  status: "error"
  code: string
  message: string
  errors?: FieldError[]
}

export interface PublicUser {
  id: string
  email: string
  name: string | null
  role: UserRole
  status: UserStatus
  suspendedAt: string | null
  suspendedReason: string | null
  avatarUrl: string | null
  bio: string | null
  phone: string | null
  location: string | null
  pendingEmail: string | null
  publicMetadata: MetadataMap
  emailVerified: boolean
  emailVerifiedAt: string | null
  hasPassword: boolean
  mfaEnabled: boolean
  mfaEnabledAt: string | null
  linkedProviders: OAuthProvider[]
  isDeveloper?: boolean
  developerCompany?: string | null
  developerOnboardedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface AdminUser extends PublicUser {
  privateMetadata: MetadataMap
}

export interface AdminUsersStats {
  totalUsers: number
  activeUsers: number
  suspendedUsers: number
  adminUsers: number
  mfaEnabledUsers: number
}

export interface AdminUsersPageData {
  items: AdminUser[]
  total: number
  page: number
  limit: number
  totalPages: number
  stats: AdminUsersStats
}

export interface PublicSession {
  id: string
  ipAddress: string | null
  userAgent: string | null
  authMethod: AuthMethod
  deviceName: string | null
  browser: string | null
  os: string | null
  deviceType: string | null
  isTrustedDevice: boolean
  expiresAt: string
  lastUsedAt: string
  createdAt: string
  isCurrent: boolean
}

export type LoginResponseData =
  | {
      mfaRequired?: false
      accessToken: string
      sessionId: string
      user: PublicUser
    }
  | {
      mfaRequired: true
      challengeToken: string
      methods: MfaMethod[]
    }

export interface RefreshResponseData {
  accessToken: string
  sessionId: string
}

export interface OAuthProvidersMap {
  google: boolean
  github: boolean
}

export interface MfaStatusData {
  mfaEnabled: boolean
  mfaEnabledAt: string | null
  recoveryCodesRemaining: number
}

export interface TotpSetupData {
  otpauthUrl: string
  manualSecret: string
  qrCodeDataUrl: string
}

export interface PublicTrustedDevice {
  id: string
  deviceName: string
  browser: string | null
  os: string | null
  deviceType: string | null
  ipAddress: string | null
  lastUsedAt: string
  expiresAt: string
  createdAt: string
  isCurrent: boolean
}

export interface PublicLoginHistoryItem {
  id: string
  eventType: LoginHistoryEventType
  authMethod: AuthMethod | MfaMethod
  status: LoginHistoryStatus
  failureReason: string | null
  ipAddress: string | null
  browser: string | null
  os: string | null
  deviceType: string | null
  createdAt: string
}

export interface LoginHistoryPageData {
  items: PublicLoginHistoryItem[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export type OrgRole = "owner" | "admin" | "member" | "viewer"
export type ConfigurableOrgRole = Exclude<OrgRole, "owner">

export type OrgPermission =
  | "org:read"
  | "org:update"
  | "org:delete"
  | "org:members:read"
  | "org:members:invite"
  | "org:members:remove"
  | "org:roles:assign"
  | "org:permissions:manage"
  | "org:owner:transfer"
  | "org:activity:read"

export interface PublicOrganization {
  id: string
  name: string
  slug: string
  logoUrl: string | null
  metadata: MetadataMap
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export interface UserOrganizationSummary {
  organization: PublicOrganization
  role: OrgRole
  permissions: OrgPermission[]
  joinedAt: string
  memberCount: number
}

export interface PublicOrganizationMember {
  id: string
  organizationId: string
  userId: string
  email: string
  name: string | null
  avatarUrl: string | null
  status: UserStatus
  role: OrgRole
  invitedBy: string | null
  joinedAt: string
  updatedAt: string
}

export type OrganizationInvitationStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "revoked"
  | "expired"

export interface PublicOrganizationInvitation {
  id: string
  organizationId: string
  organizationName: string
  organizationSlug: string
  organizationLogoUrl: string | null
  email: string
  role: ConfigurableOrgRole
  status: OrganizationInvitationStatus
  inviterName: string | null
  inviterEmail: string | null
  expiresAt: string
  respondedAt: string | null
  createdAt: string
}

export interface PublicOrganizationActivityLog {
  id: string
  organizationId: string
  actorUserId: string | null
  actorEmail: string | null
  actorName: string | null
  action: string
  targetType: string | null
  targetId: string | null
  metadata: MetadataMap
  ipAddress: string | null
  createdAt: string
}

export interface OrgActivityPageData {
  items: PublicOrganizationActivityLog[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface OrgPermissionMatrix {
  allPermissions: OrgPermission[]
  roles: Record<OrgRole, OrgPermission[]>
}

export type AppEnvironment = "development" | "staging" | "production"
export type ApiKeyType = "publishable" | "secret"
export type ApiKeyScope =
  | "auth:read"
  | "auth:write"
  | "users:read"
  | "users:write"
  | "sessions:read"
  | "sessions:revoke"
  | "analytics:read"

export interface ApplicationSettings {
  allowPasswordLogin: boolean
  allowOAuth: boolean
  allowPasswordless: boolean
  requireEmailVerification: boolean
  requireMfa: boolean
  accessTokenTtlSeconds: number
  refreshTokenTtlDays: number
  webhookUrl: string | null
}

export interface PublicApplication {
  id: string
  ownerUserId: string
  organizationId: string | null
  name: string
  slug: string
  environment: AppEnvironment
  description: string | null
  allowedDomains: string[]
  redirectUrls: string[]
  settings: ApplicationSettings
  createdAt: string
  updatedAt: string
}

export interface PublicApplicationApiKey {
  id: string
  applicationId: string
  name: string
  keyType: ApiKeyType
  keyPrefix: string
  publishableKey: string | null
  scopes: ApiKeyScope[]
  status: "active" | "revoked" | "expired"
  lastUsedAt: string | null
  expiresAt: string | null
  revokedAt: string | null
  createdAt: string
}

export interface ApplicationUsageAnalytics {
  range: "24h" | "7d" | "30d"
  totalRequests: number
  successCount: number
  clientErrorCount: number
  serverErrorCount: number
  errorRate: number
  avgLatencyMs: number
  p95LatencyMs: number
  publishableRequests: number
  secretRequests: number
  buckets: Array<{
    bucket: string
    total: number
    errors: number
  }>
  topEndpoints: Array<{
    endpoint: string
    method: string
    count: number
    avgLatencyMs: number
  }>
}

export type AppAuthEventStatus = "success" | "failed" | "blocked"

export interface PublicApplicationAuthEvent {
  id: string
  applicationId: string
  userId: string | null
  email: string | null
  eventType: string
  authMethod: string | null
  status: AppAuthEventStatus
  reason: string | null
  ipAddress: string | null
  userAgent: string | null
  metadata: MetadataMap
  createdAt: string
}

export interface AppAuthEventsPageData {
  items: PublicApplicationAuthEvent[]
  total: number
  page: number
  limit: number
  totalPages: number
}
