import axios, { AxiosError, InternalAxiosRequestConfig } from "axios"
import type {
  AdminUser,
  AdminUsersPageData,
  ApiErrorResponse,
  ApiSuccessResponse,
  FieldError,
  LoginHistoryPageData,
  LoginHistoryStatus,
  LoginResponseData,
  MetadataMap,
  MfaMethod,
  MfaStatusData,
  OAuthProvider,
  OAuthProvidersMap,
  PublicSession,
  PublicTrustedDevice,
  PublicUser,
  RefreshResponseData,
  TotpSetupData,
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
let activeRefreshPromise: Promise<RefreshResponseData | null> | null = null
let onSessionExpiredCallback: (() => void) | null = null

export function setAccessToken(token: string | null): void {
  accessToken = token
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

export async function refreshAccessToken(): Promise<RefreshResponseData | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise
  }

  activeRefreshPromise = (async () => {
    try {
      const response = await apiClient.post<ApiSuccessResponse<RefreshResponseData>>(
        "/api/v1/auth/refresh",
        undefined,
        { _skipAuthRefresh: true } as RetryableRequestConfig,
      )
      const data = response.data?.data
      if (!data?.accessToken) {
        setAccessToken(null)
        return null
      }
      setAccessToken(data.accessToken)
      return data
    } catch {
      setAccessToken(null)
      return null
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
      onSessionExpiredCallback?.()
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
