import axios, { AxiosError, InternalAxiosRequestConfig } from "axios"
import type {
  AdminUser,
  AdminUsersPageData,
  ApiErrorResponse,
  ApiKeyScope,
  ApiKeyType,
  ApiSuccessResponse,
  AppAuthEventStatus,
  AppAuthEventsPageData,
  AppEnvironment,
  ApplicationSettings,
  ApplicationUsageAnalytics,
  ConfigurableOrgRole,
  FieldError,
  LoginHistoryPageData,
  LoginHistoryStatus,
  LoginResponseData,
  MetadataMap,
  MfaMethod,
  MfaStatusData,
  OAuthProvider,
  OAuthProvidersMap,
  OrgActivityPageData,
  OrgPermission,
  OrgPermissionMatrix,
  OrgRole,
  PublicApplication,
  PublicApplicationApiKey,
  PublicOrganization,
  PublicOrganizationInvitation,
  PublicOrganizationMember,
  PublicSession,
  PublicTrustedDevice,
  PublicUser,
  RefreshResponseData,
  TotpSetupData,
  UserOrganizationSummary,
  UserRole,
  UserStatus,
} from "@/types/auth"

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:5000"

export class ApiClientError extends Error {
  public readonly statusCode: number
  public readonly code: string
  public readonly errors: FieldError[]

  constructor(
    message: string,
    statusCode: number,
    code = "API_ERROR",
    errors: FieldError[] = [],
  ) {
    super(message)
    this.name = "ApiClientError"
    this.statusCode = statusCode
    this.code = code
    this.errors = errors
  }
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
  _skipAuthRefresh?: boolean
}

// Store short-lived access JWT strictly in memory (never localStorage)
let accessToken: string | null = null
let lastRefreshedAt = 0
let lastRefreshedSessionId: string | null = null
let activeRefreshPromise: Promise<RefreshResponseData | null> | null = null
let onSessionExpiredCallback: (() => void) | null = null
let sessionExpiredNotified = false

const authChannel =
  typeof window !== "undefined" && "BroadcastChannel" in window
    ? new BroadcastChannel("gonabase_auth_sync")
    : null

if (authChannel) {
  authChannel.onmessage = (
    event: MessageEvent<{
      type?: string
      accessToken?: string | null
      sessionId?: string | null
    }>,
  ) => {
    if (event.data?.type === "TOKEN_REFRESHED" && event.data.accessToken) {
      accessToken = event.data.accessToken
      lastRefreshedAt = Date.now()
      lastRefreshedSessionId = event.data.sessionId ?? null
      sessionExpiredNotified = false
    } else if (event.data?.type === "SESSION_CLEARED") {
      accessToken = null
      lastRefreshedAt = 0
      lastRefreshedSessionId = null
    }
  }
}

export function setAccessToken(token: string | null): void {
  accessToken = token
  if (token) {
    sessionExpiredNotified = false
  } else {
    lastRefreshedAt = 0
    lastRefreshedSessionId = null
  }
}

export function getAccessToken(): string | null {
  return accessToken
}

export function registerSessionExpiredHandler(cb: () => void): () => void {
  onSessionExpiredCallback = cb
  return () => {
    if (onSessionExpiredCallback === cb) {
      onSessionExpiredCallback = null
    }
  }
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
    "X-Requested-With": "GoNaBase",
  },
})

function normalizeAxiosError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error
  }

  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<ApiErrorResponse>
    if (!axiosErr.response) {
      return new ApiClientError(
        "Cannot reach the GoNaBase API. Confirm the backend is running on port 5000.",
        0,
        "NETWORK_ERROR",
      )
    }

    const data = axiosErr.response.data
    return new ApiClientError(
      data?.message || `Request failed with status ${axiosErr.response.status}`,
      axiosErr.response.status,
      data?.code || "API_ERROR",
      data?.errors ?? [],
    )
  }

  return new ApiClientError("An unexpected error occurred.", 500, "UNKNOWN_ERROR")
}

async function postRefreshOnce(): Promise<RefreshResponseData | null> {
  const response = await apiClient.post<ApiSuccessResponse<RefreshResponseData>>(
    "/api/v1/auth/refresh",
    undefined,
    { _skipAuthRefresh: true } as RetryableRequestConfig,
  )
  const data = response.data?.data
  if (!data?.accessToken) {
    return null
  }
  return data
}

export async function refreshAccessToken(): Promise<RefreshResponseData | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise
  }

  const runRefresh = async (): Promise<RefreshResponseData | null> => {
    try {
      // If another tab just refreshed within the last 5 seconds, reuse its broadcast token.
      if (
        accessToken &&
        lastRefreshedSessionId &&
        Date.now() - lastRefreshedAt < 5_000
      ) {
        return { accessToken, sessionId: lastRefreshedSessionId }
      }

      const data = await postRefreshOnce()
      if (!data?.accessToken) {
        setAccessToken(null)
        return null
      }
      setAccessToken(data.accessToken)
      lastRefreshedAt = Date.now()
      lastRefreshedSessionId = data.sessionId
      authChannel?.postMessage({
        type: "TOKEN_REFRESHED",
        accessToken: data.accessToken,
        sessionId: data.sessionId,
      })
      // Allow BroadcastChannel listeners in waiting tabs to receive the new token before releasing the lock.
      await new Promise((resolve) => setTimeout(resolve, 25))
      return data
    } catch {
      setAccessToken(null)
      return null
    }
  }

  activeRefreshPromise = (async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.locks?.request) {
        return await navigator.locks.request("gonabase_refresh_lock", runRefresh)
      }
      return await runRefresh()
    } finally {
      activeRefreshPromise = null
    }
  })()

  return activeRefreshPromise
}

apiClient.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorResponse>) => {
    const originalConfig = error.config as RetryableRequestConfig | undefined

    if (
      error.response?.status === 401 &&
      originalConfig &&
      !originalConfig._retry &&
      !originalConfig._skipAuthRefresh &&
      !originalConfig.url?.includes("/api/v1/auth/login") &&
      !originalConfig.url?.includes("/api/v1/auth/refresh") &&
      !originalConfig.url?.includes("/api/v1/auth/mfa/verify")
    ) {
      originalConfig._retry = true
      const refreshed = await refreshAccessToken()
      if (refreshed) {
        originalConfig.headers.Authorization = `Bearer ${refreshed.accessToken}`
        return apiClient.request(originalConfig)
      }
      if (!sessionExpiredNotified) {
        sessionExpiredNotified = true
        authChannel?.postMessage({ type: "SESSION_CLEARED" })
        onSessionExpiredCallback?.()
      }
    }

    return Promise.reject(normalizeAxiosError(error))
  },
)

export const authApi = {
  async register(payload: { email: string; password: string; name?: string }) {
    const res = await apiClient.post<ApiSuccessResponse<{ user: PublicUser }>>(
      "/api/v1/auth/register",
      payload,
    )
    return res.data
  },

  async verifyEmail(token: string) {
    const res = await apiClient.post<ApiSuccessResponse<{ user: PublicUser }>>(
      "/api/v1/auth/verify-email",
      { token },
    )
    return res.data
  },

  async resendVerification(email: string) {
    const res = await apiClient.post<ApiSuccessResponse<null>>(
      "/api/v1/auth/resend-verification",
      { email },
    )
    return res.data
  },

  async login(payload: { email: string; password: string }) {
    const res = await apiClient.post<ApiSuccessResponse<LoginResponseData>>(
      "/api/v1/auth/login",
      payload,
      { _skipAuthRefresh: true } as RetryableRequestConfig,
    )
    return res.data
  },

  async getProviders() {
    const res = await apiClient.get<ApiSuccessResponse<{ providers: OAuthProvidersMap }>>(
      "/api/v1/auth/providers",
    )
    return res.data
  },

  getOAuthStartUrl(provider: OAuthProvider): string {
    return `${API_BASE_URL}/api/v1/auth/oauth/${provider}`
  },

  async startOAuthLink(provider: OAuthProvider) {
    const res = await apiClient.post<ApiSuccessResponse<{ authorizationUrl: string }>>(
      `/api/v1/auth/oauth/${provider}/link`,
    )
    return res.data
  },

  async unlinkOAuth(provider: OAuthProvider) {
    const res = await apiClient.delete<ApiSuccessResponse<null>>(
      `/api/v1/auth/oauth/${provider}`,
    )
    return res.data
  },

  async oauthExchange(code: string) {
    const res = await apiClient.post<ApiSuccessResponse<LoginResponseData>>(
      "/api/v1/auth/oauth/exchange",
      { code },
      { _skipAuthRefresh: true } as RetryableRequestConfig,
    )
    return res.data
  },

  async requestOtp(email: string) {
    const res = await apiClient.post<ApiSuccessResponse<null>>(
      "/api/v1/auth/otp/request",
      { email },
    )
    return res.data
  },

  async verifyOtp(payload: { email: string; code: string }) {
    const res = await apiClient.post<ApiSuccessResponse<LoginResponseData>>(
      "/api/v1/auth/otp/verify",
      payload,
      { _skipAuthRefresh: true } as RetryableRequestConfig,
    )
    return res.data
  },

  async requestMagicLink(email: string) {
    const res = await apiClient.post<ApiSuccessResponse<null>>(
      "/api/v1/auth/magic-link/request",
      { email },
    )
    return res.data
  },

  async verifyMagicLink(token: string) {
    const res = await apiClient.post<ApiSuccessResponse<LoginResponseData>>(
      "/api/v1/auth/magic-link/verify",
      { token },
      { _skipAuthRefresh: true } as RetryableRequestConfig,
    )
    return res.data
  },

  async verifyMfa(payload: {
    challengeToken: string
    method: MfaMethod
    code: string
    rememberDevice: boolean
  }) {
    const res = await apiClient.post<ApiSuccessResponse<LoginResponseData>>(
      "/api/v1/auth/mfa/verify",
      payload,
      { _skipAuthRefresh: true } as RetryableRequestConfig,
    )
    return res.data
  },

  async logout() {
    const res = await apiClient.post<ApiSuccessResponse<null>>(
      "/api/v1/auth/logout",
      undefined,
      { _skipAuthRefresh: true } as RetryableRequestConfig,
    )
    return res.data
  },

  async logoutAll() {
    const res = await apiClient.post<ApiSuccessResponse<{ revokedSessions: number }>>(
      "/api/v1/auth/logout-all",
    )
    return res.data
  },

  async forgotPassword(email: string) {
    const res = await apiClient.post<ApiSuccessResponse<null>>(
      "/api/v1/auth/forgot-password",
      { email },
    )
    return res.data
  },

  async resetPassword(payload: { token: string; password: string }) {
    const res = await apiClient.post<ApiSuccessResponse<null>>(
      "/api/v1/auth/reset-password",
      payload,
    )
    return res.data
  },

  async getMe() {
    const res = await apiClient.get<ApiSuccessResponse<{ user: PublicUser }>>(
      "/api/v1/users/me",
    )
    return res.data
  },

  async updatePassword(payload: { currentPassword?: string; newPassword: string }) {
    const res = await apiClient.post<ApiSuccessResponse<null>>(
      "/api/v1/users/me/password",
      payload,
    )
    return res.data
  },

  async updateProfile(payload: {
    name?: string | null
    bio?: string | null
    phone?: string | null
    location?: string | null
    publicMetadata?: MetadataMap
  }) {
    const res = await apiClient.patch<ApiSuccessResponse<{ user: PublicUser }>>(
      "/api/v1/users/me",
      payload,
    )
    return res.data
  },

  async uploadAvatar(dataUrl: string) {
    const res = await apiClient.post<ApiSuccessResponse<{ user: PublicUser }>>(
      "/api/v1/users/me/avatar",
      { dataUrl },
    )
    return res.data
  },

  async removeAvatar() {
    const res = await apiClient.delete<ApiSuccessResponse<{ user: PublicUser }>>(
      "/api/v1/users/me/avatar",
    )
    return res.data
  },

  async requestEmailChange(payload: { newEmail: string; currentPassword?: string }) {
    const res = await apiClient.post<ApiSuccessResponse<{ pendingEmail: string }>>(
      "/api/v1/users/me/email",
      payload,
    )
    return res.data
  },

  async confirmEmailChange(token: string) {
    const res = await apiClient.post<ApiSuccessResponse<{ user: PublicUser }>>(
      "/api/v1/users/me/email/confirm",
      { token },
    )
    return res.data
  },

  async deleteAccount(payload: { password?: string; confirmation: "DELETE" }) {
    const res = await apiClient.delete<ApiSuccessResponse<null>>("/api/v1/users/me", {
      data: payload,
    })
    return res.data
  },

  async adminListUsers(params: {
    search?: string
    role?: UserRole
    status?: UserStatus
    verified?: boolean
    mfa?: boolean
    sort?: "newest" | "oldest" | "email"
    page: number
    limit: number
  }) {
    const res = await apiClient.get<ApiSuccessResponse<AdminUsersPageData>>(
      "/api/v1/admin/users",
      { params },
    )
    return res.data
  },

  async adminUpdateUser(
    userId: string,
    payload: {
      name?: string | null
      role?: UserRole
      publicMetadata?: MetadataMap
      privateMetadata?: MetadataMap
    },
  ) {
    const res = await apiClient.patch<ApiSuccessResponse<{ user: AdminUser }>>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}`,
      payload,
    )
    return res.data
  },

  async adminSuspendUser(userId: string, reason: string) {
    const res = await apiClient.post<ApiSuccessResponse<{ user: AdminUser }>>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}/suspend`,
      { reason },
    )
    return res.data
  },

  async adminUnsuspendUser(userId: string) {
    const res = await apiClient.post<ApiSuccessResponse<{ user: AdminUser }>>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}/unsuspend`,
    )
    return res.data
  },

  async adminDeleteUser(userId: string) {
    const res = await apiClient.delete<ApiSuccessResponse<null>>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}`,
    )
    return res.data
  },

  async getLoginHistory(params: {
    page: number
    limit: number
    status?: LoginHistoryStatus
  }) {
    const res = await apiClient.get<ApiSuccessResponse<LoginHistoryPageData>>(
      "/api/v1/users/me/login-history",
      { params },
    )
    return res.data
  },

  async getMfaStatus() {
    const res = await apiClient.get<ApiSuccessResponse<MfaStatusData>>(
      "/api/v1/mfa/status",
    )
    return res.data
  },

  async setupTotp() {
    const res = await apiClient.post<ApiSuccessResponse<TotpSetupData>>(
      "/api/v1/mfa/totp/setup",
    )
    return res.data
  },

  async verifyTotpSetup(code: string) {
    const res = await apiClient.post<ApiSuccessResponse<{ recoveryCodes: string[] }>>(
      "/api/v1/mfa/totp/verify-setup",
      { code },
    )
    return res.data
  },

  async disableTotp(payload: { password?: string; code?: string }) {
    const res = await apiClient.post<ApiSuccessResponse<null>>(
      "/api/v1/mfa/totp/disable",
      payload,
    )
    return res.data
  },

  async regenerateRecoveryCodes(payload: { password?: string; code?: string }) {
    const res = await apiClient.post<ApiSuccessResponse<{ recoveryCodes: string[] }>>(
      "/api/v1/mfa/recovery-codes/regenerate",
      payload,
    )
    return res.data
  },

  async listSessions() {
    const res = await apiClient.get<ApiSuccessResponse<{ sessions: PublicSession[] }>>(
      "/api/v1/sessions",
    )
    return res.data
  },

  async terminateSession(sessionId: string) {
    const res = await apiClient.delete<ApiSuccessResponse<null>>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}`,
    )
    return res.data
  },

  async revokeOtherSessions() {
    const res = await apiClient.post<ApiSuccessResponse<{ revokedSessions: number }>>(
      "/api/v1/sessions/revoke-others",
    )
    return res.data
  },

  async listDevices() {
    const res = await apiClient.get<ApiSuccessResponse<{ devices: PublicTrustedDevice[] }>>(
      "/api/v1/devices",
    )
    return res.data
  },

  async renameDevice(deviceId: string, deviceName: string) {
    const res = await apiClient.patch<ApiSuccessResponse<{ device: PublicTrustedDevice }>>(
      `/api/v1/devices/${encodeURIComponent(deviceId)}`,
      { deviceName },
    )
    return res.data
  },

  async revokeDevice(deviceId: string) {
    const res = await apiClient.delete<ApiSuccessResponse<null>>(
      `/api/v1/devices/${encodeURIComponent(deviceId)}`,
    )
    return res.data
  },

  async revokeAllDevices() {
    const res = await apiClient.delete<ApiSuccessResponse<{ revokedDevices: number }>>(
      "/api/v1/devices",
    )
    return res.data
  },
}

export const orgApi = {
  async listMyOrganizations() {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        organizations: UserOrganizationSummary[]
        activeOrganizationId: string | null
      }>
    >("/api/v1/organizations")
    return res.data
  },

  async createOrganization(payload: {
    name: string
    slug?: string
    logoUrl?: string | null
  }) {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        organization: PublicOrganization
        role: OrgRole
        permissions: OrgPermission[]
        accessToken: string
      }>
    >("/api/v1/organizations", payload)
    return res.data
  },

  async switchOrganization(orgId: string) {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        organization: PublicOrganization
        role: OrgRole
        permissions: OrgPermission[]
        accessToken: string
      }>
    >(`/api/v1/organizations/${encodeURIComponent(orgId)}/switch`)
    return res.data
  },

  async updateOrganization(
    orgId: string,
    payload: { name?: string; slug?: string; logoUrl?: string | null; metadata?: MetadataMap },
  ) {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ organization: PublicOrganization }>
    >(`/api/v1/organizations/${encodeURIComponent(orgId)}`, payload)
    return res.data
  },

  async deleteOrganization(orgId: string) {
    const res = await apiClient.delete<ApiSuccessResponse<{ accessToken: string }>>(
      `/api/v1/organizations/${encodeURIComponent(orgId)}`,
    )
    return res.data
  },

  async listMembers(orgId: string) {
    const res = await apiClient.get<
      ApiSuccessResponse<{ members: PublicOrganizationMember[] }>
    >(`/api/v1/organizations/${encodeURIComponent(orgId)}/members`)
    return res.data
  },

  async updateMemberRole(orgId: string, memberId: string, role: ConfigurableOrgRole) {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ member: PublicOrganizationMember }>
    >(
      `/api/v1/organizations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(memberId)}/role`,
      { role },
    )
    return res.data
  },

  async removeMember(orgId: string, memberId: string) {
    const res = await apiClient.delete<ApiSuccessResponse<null>>(
      `/api/v1/organizations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(memberId)}`,
    )
    return res.data
  },

  async leaveOrganization(orgId: string) {
    const res = await apiClient.post<ApiSuccessResponse<{ accessToken: string }>>(
      `/api/v1/organizations/${encodeURIComponent(orgId)}/leave`,
    )
    return res.data
  },

  async transferOwnership(
    orgId: string,
    payload: { targetMemberId: string; fallbackRole: "admin" | "member" },
  ) {
    const res = await apiClient.post<ApiSuccessResponse<{ accessToken: string }>>(
      `/api/v1/organizations/${encodeURIComponent(orgId)}/owner/transfer`,
      payload,
    )
    return res.data
  },

  async listOrgInvitations(orgId: string) {
    const res = await apiClient.get<
      ApiSuccessResponse<{ invitations: PublicOrganizationInvitation[] }>
    >(`/api/v1/organizations/${encodeURIComponent(orgId)}/invitations`)
    return res.data
  },

  async inviteMember(orgId: string, payload: { email: string; role: ConfigurableOrgRole }) {
    const res = await apiClient.post<
      ApiSuccessResponse<{ invitation: PublicOrganizationInvitation }>
    >(`/api/v1/organizations/${encodeURIComponent(orgId)}/invitations`, payload)
    return res.data
  },

  async resendInvitation(orgId: string, invitationId: string) {
    const res = await apiClient.post<
      ApiSuccessResponse<{ invitation: PublicOrganizationInvitation }>
    >(
      `/api/v1/organizations/${encodeURIComponent(orgId)}/invitations/${encodeURIComponent(invitationId)}/resend`,
    )
    return res.data
  },

  async revokeInvitation(orgId: string, invitationId: string) {
    const res = await apiClient.delete<ApiSuccessResponse<null>>(
      `/api/v1/organizations/${encodeURIComponent(orgId)}/invitations/${encodeURIComponent(invitationId)}`,
    )
    return res.data
  },

  async getPermissionMatrix(orgId: string) {
    const res = await apiClient.get<ApiSuccessResponse<OrgPermissionMatrix>>(
      `/api/v1/organizations/${encodeURIComponent(orgId)}/permissions`,
    )
    return res.data
  },

  async updateRolePermissions(
    orgId: string,
    payload: { role: ConfigurableOrgRole; permissions: OrgPermission[] },
  ) {
    const res = await apiClient.put<
      ApiSuccessResponse<{ roles: Record<OrgRole, OrgPermission[]> }>
    >(`/api/v1/organizations/${encodeURIComponent(orgId)}/permissions`, payload)
    return res.data
  },

  async listActivity(
    orgId: string,
    params: { page?: number; limit?: number; action?: string } = {},
  ) {
    const res = await apiClient.get<ApiSuccessResponse<OrgActivityPageData>>(
      `/api/v1/organizations/${encodeURIComponent(orgId)}/activity`,
      { params },
    )
    return res.data
  },
}

export const invitationApi = {
  async listMyInvitations() {
    const res = await apiClient.get<
      ApiSuccessResponse<{ invitations: PublicOrganizationInvitation[] }>
    >("/api/v1/invitations/me")
    return res.data
  },

  async previewInvitation(token: string) {
    const res = await apiClient.post<
      ApiSuccessResponse<{ invitation: PublicOrganizationInvitation }>
    >("/api/v1/invitations/preview", { token })
    return res.data
  },

  async acceptInvitation(payload: { token?: string; invitationId?: string }) {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        organization: PublicOrganization
        role: OrgRole
        permissions: OrgPermission[]
        accessToken: string
      }>
    >("/api/v1/invitations/accept", payload)
    return res.data
  },

  async rejectInvitation(payload: { token?: string; invitationId?: string }) {
    const res = await apiClient.post<ApiSuccessResponse<null>>(
      "/api/v1/invitations/reject",
      payload,
    )
    return res.data
  },
}

export const developerApi = {
  async registerDeveloper(payload: {
    email: string
    password: string
    name: string
    companyName?: string
  }) {
    const res = await apiClient.post<ApiSuccessResponse<{ user: PublicUser }>>(
      "/api/v1/developers/register",
      payload,
    )
    return res.data
  },

  async enrollDeveloper(companyName?: string) {
    const res = await apiClient.post<ApiSuccessResponse<{ user: PublicUser }>>(
      "/api/v1/developers/enroll",
      companyName ? { companyName } : {},
    )
    return res.data
  },

  async listApplications() {
    const res = await apiClient.get<
      ApiSuccessResponse<{ applications: PublicApplication[] }>
    >("/api/v1/applications")
    return res.data
  },

  async createApplication(payload: {
    name: string
    slug?: string
    environment: AppEnvironment
    description?: string | null
  }) {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        application: PublicApplication
        publishableKey: PublicApplicationApiKey
        secretKey: { key: PublicApplicationApiKey; rawSecretKey: string }
      }>
    >("/api/v1/applications", payload)
    return res.data
  },

  async getApplication(appId: string) {
    const res = await apiClient.get<
      ApiSuccessResponse<{ application: PublicApplication }>
    >(`/api/v1/applications/${encodeURIComponent(appId)}`)
    return res.data
  },

  async updateSettings(
    appId: string,
    payload: {
      name?: string
      description?: string | null
      environment?: AppEnvironment
      settings?: Partial<ApplicationSettings>
    },
  ) {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ application: PublicApplication }>
    >(`/api/v1/applications/${encodeURIComponent(appId)}/settings`, payload)
    return res.data
  },

  async updateDomains(appId: string, allowedDomains: string[]) {
    const res = await apiClient.put<
      ApiSuccessResponse<{ application: PublicApplication }>
    >(`/api/v1/applications/${encodeURIComponent(appId)}/domains`, {
      allowedDomains,
    })
    return res.data
  },

  async updateRedirects(appId: string, redirectUrls: string[]) {
    const res = await apiClient.put<
      ApiSuccessResponse<{ application: PublicApplication }>
    >(`/api/v1/applications/${encodeURIComponent(appId)}/redirects`, {
      redirectUrls,
    })
    return res.data
  },

  async deleteApplication(appId: string) {
    const res = await apiClient.delete<ApiSuccessResponse<null>>(
      `/api/v1/applications/${encodeURIComponent(appId)}`,
    )
    return res.data
  },

  async listApiKeys(appId: string) {
    const res = await apiClient.get<
      ApiSuccessResponse<{ apiKeys: PublicApplicationApiKey[] }>
    >(`/api/v1/applications/${encodeURIComponent(appId)}/keys`)
    return res.data
  },

  async createApiKey(
    appId: string,
    payload: {
      name: string
      keyType: ApiKeyType
      scopes: ApiKeyScope[]
      expiresInDays?: number | null
    },
  ) {
    const res = await apiClient.post<
      ApiSuccessResponse<{ apiKey: PublicApplicationApiKey; rawKey: string }>
    >(`/api/v1/applications/${encodeURIComponent(appId)}/keys`, payload)
    return res.data
  },

  async rotateApiKey(appId: string, keyId: string) {
    const res = await apiClient.post<
      ApiSuccessResponse<{ apiKey: PublicApplicationApiKey; rawKey: string }>
    >(
      `/api/v1/applications/${encodeURIComponent(appId)}/keys/${encodeURIComponent(keyId)}/rotate`,
    )
    return res.data
  },

  async revokeApiKey(appId: string, keyId: string) {
    const res = await apiClient.delete<ApiSuccessResponse<null>>(
      `/api/v1/applications/${encodeURIComponent(appId)}/keys/${encodeURIComponent(keyId)}`,
    )
    return res.data
  },

  async getAnalytics(appId: string, range: "24h" | "7d" | "30d" = "7d") {
    const res = await apiClient.get<
      ApiSuccessResponse<{ analytics: ApplicationUsageAnalytics }>
    >(`/api/v1/applications/${encodeURIComponent(appId)}/analytics`, {
      params: { range },
    })
    return res.data
  },

  async listEvents(
    appId: string,
    params: {
      page?: number
      limit?: number
      status?: AppAuthEventStatus
      search?: string
    } = {},
  ) {
    const res = await apiClient.get<ApiSuccessResponse<AppAuthEventsPageData>>(
      `/api/v1/applications/${encodeURIComponent(appId)}/events`,
      { params },
    )
    return res.data
  },
}
