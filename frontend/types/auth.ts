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
