"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  authApi,
  refreshAccessToken,
  registerSessionExpiredHandler,
  setAccessToken,
} from "@/lib/api"
import type { PublicUser } from "@/types/auth"

interface AuthContextValue {
  user: PublicUser | null
  sessionId: string | null
  isLoading: boolean
  isAuthenticated: boolean
  setSession: (data: { accessToken: string; sessionId: string; user: PublicUser }) => void
  clearSession: () => void
  refreshProfile: () => Promise<void>
}

const AuthContext = React.createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = React.useState<PublicUser | null>(null)
  const [sessionId, setSessionId] = React.useState<string | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)

  const clearSession = React.useCallback(() => {
    setAccessToken(null)
    setUser(null)
    setSessionId(null)
    queryClient.clear()
  }, [queryClient])

  const setSession = React.useCallback(
    (data: { accessToken: string; sessionId: string; user: PublicUser }) => {
      setAccessToken(data.accessToken)
      setSessionId(data.sessionId)
      setUser(data.user)
    },
    [],
  )

  React.useEffect(() => {
    return registerSessionExpiredHandler(() => {
      clearSession()
      toast.error("Your session expired. Sign in again to continue.")
    })
  }, [clearSession])

  // Restore session on app load using the HttpOnly refresh cookie
  React.useEffect(() => {
    let active = true

    async function bootstrapSession() {
      try {
        const refreshed = await refreshAccessToken()
        if (!refreshed || !active) {
          return
        }
        const profileRes = await authApi.getMe()
        if (!active) return

        setSessionId(refreshed.sessionId)
        setUser(profileRes.data.user)
      } catch {
        if (active) {
          clearSession()
        }
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    void bootstrapSession()
    return () => {
      active = false
    }
  }, [clearSession])

  const refreshProfile = React.useCallback(async () => {
    const res = await authApi.getMe()
    setUser(res.data.user)
  }, [])

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      sessionId,
      isLoading,
      isAuthenticated: Boolean(user),
      setSession,
      clearSession,
      refreshProfile,
    }),
    [user, sessionId, isLoading, setSession, clearSession, refreshProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext)
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider")
  }
  return ctx
}
