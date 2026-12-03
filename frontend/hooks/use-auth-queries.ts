"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { authApi, refreshAccessToken } from "@/lib/api"
import { useAuth } from "@/context/auth-context"
import type {
  LoginHistoryStatus,
  LoginResponseData,
  MetadataMap,
  MfaMethod,
  OAuthProvider,
  UserRole,
  UserStatus,
} from "@/types/auth"

export const authQueryKeys = {
  providers: ["auth", "providers"] as const,
  sessions: ["auth", "sessions"] as const,
  mfaStatus: ["auth", "mfaStatus"] as const,
  devices: ["auth", "devices"] as const,
  loginHistory: (page: number, status?: LoginHistoryStatus) =>
    ["auth", "loginHistory", page, status ?? "all"] as const,
  adminUsers: (params: {
    search?: string
    role?: UserRole
    status?: UserStatus
    verified?: boolean
    mfa?: boolean
    sort?: string
    page: number
  }) => ["admin", "users", params] as const,
}

function applyLoginSuccess(
  resData: LoginResponseData,
  setSession: ReturnType<typeof useAuth>["setSession"],
) {
  if (!resData.mfaRequired) {
    setSession({
      accessToken: resData.accessToken,
      sessionId: resData.sessionId,
      user: resData.user,
    })
  }
}

export function useProvidersQuery() {
  return useQuery({
    queryKey: authQueryKeys.providers,
    queryFn: async () => {
      const res = await authApi.getProviders()
      return res.data.providers
    },
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  })
}

export function useLoginMutation() {
  const { setSession } = useAuth()

  return useMutation({
    mutationFn: (payload: { email: string; password: string }) =>
      authApi.login(payload),
    onSuccess: (res) => {
      applyLoginSuccess(res.data, setSession)
    },
  })
}

export function useOAuthExchangeMutation() {
  const { setSession } = useAuth()

  return useMutation({
    mutationFn: (code: string) => authApi.oauthExchange(code),
    onSuccess: (res) => {
      applyLoginSuccess(res.data, setSession)
    },
  })
}

export function useRequestOtpMutation() {
  return useMutation({
    mutationFn: (email: string) => authApi.requestOtp(email),
  })
}

export function useVerifyOtpMutation() {
  const { setSession } = useAuth()

  return useMutation({
    mutationFn: (payload: { email: string; code: string }) =>
      authApi.verifyOtp(payload),
    onSuccess: (res) => {
      applyLoginSuccess(res.data, setSession)
    },
  })
}

export function useRequestMagicLinkMutation() {
  return useMutation({
    mutationFn: (email: string) => authApi.requestMagicLink(email),
  })
}

export function useVerifyMagicLinkMutation() {
  const { setSession } = useAuth()

  return useMutation({
    mutationFn: (token: string) => authApi.verifyMagicLink(token),
    onSuccess: (res) => {
      applyLoginSuccess(res.data, setSession)
    },
  })
}

export function useVerifyMfaMutation() {
  const { setSession } = useAuth()

  return useMutation({
    mutationFn: (payload: {
      challengeToken: string
      method: MfaMethod
      code: string
      rememberDevice: boolean
    }) => authApi.verifyMfa(payload),
    onSuccess: (res) => {
      applyLoginSuccess(res.data, setSession)
    },
  })
}

export function useRegisterMutation() {
  return useMutation({
    mutationFn: (payload: { email: string; password: string; name?: string }) =>
      authApi.register(payload),
  })
}

export function useVerifyEmailMutation() {
  return useMutation({
    mutationFn: (token: string) => authApi.verifyEmail(token),
  })
}

export function useResendVerificationMutation() {
  return useMutation({
    mutationFn: (email: string) => authApi.resendVerification(email),
  })
}

export function useForgotPasswordMutation() {
  return useMutation({
    mutationFn: (email: string) => authApi.forgotPassword(email),
  })
}

export function useResetPasswordMutation() {
  return useMutation({
    mutationFn: (payload: { token: string; password: string }) =>
      authApi.resetPassword(payload),
  })
}

export function useLogoutMutation() {
  const { clearSession } = useAuth()

  return useMutation({
    mutationFn: () => authApi.logout(),
    onSettled: () => {
      clearSession()
    },
  })
}

export function useLogoutAllMutation() {
  const { clearSession } = useAuth()

  return useMutation({
    mutationFn: () => authApi.logoutAll(),
    onSuccess: () => {
      clearSession()
    },
  })
}

export function useSessionsQuery(enabled: boolean) {
  return useQuery({
    queryKey: authQueryKeys.sessions,
    queryFn: async () => {
      const res = await authApi.listSessions()
      return res.data.sessions
    },
    enabled,
  })
}

export function useTerminateSessionMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (sessionId: string) => authApi.terminateSession(sessionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authQueryKeys.sessions })
    },
  })
}

export function useRevokeOtherSessionsMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => authApi.revokeOtherSessions(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authQueryKeys.sessions })
    },
  })
}

export function useRotateTokenMutation() {
  const queryClient = useQueryClient()
  const { refreshProfile } = useAuth()

  return useMutation({
    mutationFn: async () => {
      const refreshed = await refreshAccessToken()
      if (!refreshed) {
        throw new Error("Token rotation failed. Sign in again.")
      }
      await refreshProfile()
      return refreshed
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authQueryKeys.sessions })
    },
  })
}

export function useMfaStatusQuery(enabled: boolean) {
  return useQuery({
    queryKey: authQueryKeys.mfaStatus,
    queryFn: async () => {
      const res = await authApi.getMfaStatus()
      return res.data
    },
    enabled,
  })
}

export function useTotpSetupMutation() {
  return useMutation({
    mutationFn: () => authApi.setupTotp(),
  })
}

export function useTotpVerifySetupMutation() {
  const queryClient = useQueryClient()
  const { refreshProfile } = useAuth()

  return useMutation({
    mutationFn: (code: string) => authApi.verifyTotpSetup(code),
    onSuccess: async () => {
      await Promise.all([
        refreshProfile(),
        queryClient.invalidateQueries({ queryKey: authQueryKeys.mfaStatus }),
      ])
    },
  })
}

export function useDisableMfaMutation() {
  const queryClient = useQueryClient()
  const { refreshProfile } = useAuth()

  return useMutation({
    mutationFn: (payload: { password?: string; code?: string }) =>
      authApi.disableTotp(payload),
    onSuccess: async () => {
      await Promise.all([
        refreshProfile(),
        queryClient.invalidateQueries({ queryKey: authQueryKeys.mfaStatus }),
        queryClient.invalidateQueries({ queryKey: authQueryKeys.devices }),
      ])
    },
  })
}

export function useRegenerateRecoveryCodesMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: { password?: string; code?: string }) =>
      authApi.regenerateRecoveryCodes(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authQueryKeys.mfaStatus })
    },
  })
}

export function useDevicesQuery(enabled: boolean) {
  return useQuery({
    queryKey: authQueryKeys.devices,
    queryFn: async () => {
      const res = await authApi.listDevices()
      return res.data.devices
    },
    enabled,
  })
}

export function useRenameDeviceMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ deviceId, deviceName }: { deviceId: string; deviceName: string }) =>
      authApi.renameDevice(deviceId, deviceName),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authQueryKeys.devices })
    },
  })
}

export function useRevokeDeviceMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (deviceId: string) => authApi.revokeDevice(deviceId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authQueryKeys.devices })
    },
  })
}

export function useRevokeAllDevicesMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => authApi.revokeAllDevices(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authQueryKeys.devices })
    },
  })
}

export function useLoginHistoryQuery(
  enabled: boolean,
  page: number,
  status?: LoginHistoryStatus,
) {
  return useQuery({
    queryKey: authQueryKeys.loginHistory(page, status),
    queryFn: async () => {
      const res = await authApi.getLoginHistory({ page, limit: 10, status })
      return res.data
    },
    enabled,
  })
}

export function useUpdatePasswordMutation() {
  const queryClient = useQueryClient()
  const { refreshProfile } = useAuth()

  return useMutation({
    mutationFn: (payload: { currentPassword?: string; newPassword: string }) =>
      authApi.updatePassword(payload),
    onSuccess: async () => {
      await Promise.all([
        refreshProfile(),
        queryClient.invalidateQueries({ queryKey: authQueryKeys.sessions }),
        queryClient.invalidateQueries({ queryKey: authQueryKeys.devices }),
      ])
    },
  })
}

export function useStartOAuthLinkMutation() {
  return useMutation({
    mutationFn: (provider: OAuthProvider) => authApi.startOAuthLink(provider),
  })
}

export function useUnlinkOAuthMutation() {
  const { refreshProfile } = useAuth()

  return useMutation({
    mutationFn: (provider: OAuthProvider) => authApi.unlinkOAuth(provider),
    onSuccess: async () => {
      await refreshProfile()
    },
  })
}

export function useUpdateProfileMutation() {
  const { refreshProfile } = useAuth()

  return useMutation({
    mutationFn: (payload: {
      name?: string | null
      bio?: string | null
      phone?: string | null
      location?: string | null
      publicMetadata?: MetadataMap
    }) => authApi.updateProfile(payload),
    onSuccess: async () => {
      await refreshProfile()
    },
  })
}

export function useUploadAvatarMutation() {
  const { refreshProfile } = useAuth()

  return useMutation({
    mutationFn: (dataUrl: string) => authApi.uploadAvatar(dataUrl),
    onSuccess: async () => {
      await refreshProfile()
    },
  })
}

export function useRemoveAvatarMutation() {
  const { refreshProfile } = useAuth()

  return useMutation({
    mutationFn: () => authApi.removeAvatar(),
    onSuccess: async () => {
      await refreshProfile()
    },
  })
}

export function useRequestEmailChangeMutation() {
  const { refreshProfile } = useAuth()

  return useMutation({
    mutationFn: (payload: { newEmail: string; currentPassword?: string }) =>
      authApi.requestEmailChange(payload),
    onSuccess: async () => {
      await refreshProfile()
    },
  })
}

export function useConfirmEmailChangeMutation() {
  const { refreshProfile } = useAuth()

  return useMutation({
    mutationFn: (token: string) => authApi.confirmEmailChange(token),
    onSuccess: async () => {
      await refreshProfile()
    },
  })
}

export function useDeleteAccountMutation() {
  const { clearSession } = useAuth()

  return useMutation({
    mutationFn: (payload: { password?: string; confirmation: "DELETE" }) =>
      authApi.deleteAccount(payload),
    onSuccess: () => {
      clearSession()
    },
  })
}

export function useAdminUsersQuery(
  enabled: boolean,
  params: {
    search?: string
    role?: UserRole
    status?: UserStatus
    verified?: boolean
    mfa?: boolean
    sort: "newest" | "oldest" | "email"
    page: number
  },
) {
  return useQuery({
    queryKey: authQueryKeys.adminUsers(params),
    queryFn: async () => {
      const res = await authApi.adminListUsers({ ...params, limit: 10 })
      return res.data
    },
    enabled,
  })
}

export function useAdminUpdateUserMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      userId,
      payload,
    }: {
      userId: string
      payload: {
        name?: string | null
        role?: UserRole
        publicMetadata?: MetadataMap
        privateMetadata?: MetadataMap
      }
    }) => authApi.adminUpdateUser(userId, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "users"] })
    },
  })
}

export function useAdminSuspendUserMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      authApi.adminSuspendUser(userId, reason),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "users"] })
    },
  })
}

export function useAdminUnsuspendUserMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (userId: string) => authApi.adminUnsuspendUser(userId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "users"] })
    },
  })
}

export function useAdminDeleteUserMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (userId: string) => authApi.adminDeleteUser(userId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "users"] })
    },
  })
}
