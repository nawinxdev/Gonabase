"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { authApi, refreshAccessToken } from "@/lib/api"
import { useAuth } from "@/context/auth-context"

export const authQueryKeys = {
  sessions: ["auth", "sessions"] as const,
}

export function useLoginMutation() {
  const { setSession } = useAuth()

  return useMutation({
    mutationFn: (payload: { email: string; password: string }) =>
      authApi.login(payload),
    onSuccess: (res) => {
      setSession({
        accessToken: res.data.accessToken,
        sessionId: res.data.sessionId,
        user: res.data.user,
      })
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
