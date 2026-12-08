"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { developerApi } from "@/lib/api"
import { useAuth } from "@/context/auth-context"
import type {
  ApiKeyScope,
  ApiKeyType,
  AppAuthEventStatus,
  AppEnvironment,
  ApplicationSettings,
} from "@/types/auth"

export const devQueryKeys = {
  apps: ["developer", "apps"] as const,
  app: (appId: string) => ["developer", "apps", appId] as const,
  keys: (appId: string) => ["developer", "apps", appId, "keys"] as const,
  analytics: (appId: string, range: "24h" | "7d" | "30d") =>
    ["developer", "apps", appId, "analytics", range] as const,
  events: (
    appId: string,
    page: number,
    status?: string,
    search?: string,
  ) => ["developer", "apps", appId, "events", page, status ?? "all", search ?? ""] as const,
}

export function useEnrollDeveloperMutation() {
  const { refreshProfile } = useAuth()
  return useMutation({
    mutationFn: (companyName?: string) => developerApi.enrollDeveloper(companyName),
    onSuccess: async () => {
      await refreshProfile()
    },
  })
}

export function useDeveloperAppsQuery(enabled = true) {
  return useQuery({
    queryKey: devQueryKeys.apps,
    queryFn: async () => {
      const res = await developerApi.listApplications()
      return res.data.applications
    },
    enabled,
  })
}

export function useCreateApplicationMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      name: string
      slug?: string
      environment: AppEnvironment
      description?: string | null
    }) => developerApi.createApplication(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: devQueryKeys.apps })
    },
  })
}

export function useDeveloperAppQuery(appId: string, enabled = true) {
  return useQuery({
    queryKey: devQueryKeys.app(appId),
    queryFn: async () => {
      const res = await developerApi.getApplication(appId)
      return res.data.application
    },
    enabled: Boolean(appId) && enabled,
  })
}

export function useUpdateAppSettingsMutation(appId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      name?: string
      description?: string | null
      environment?: AppEnvironment
      settings?: Partial<ApplicationSettings>
    }) => developerApi.updateSettings(appId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: devQueryKeys.app(appId) })
      void queryClient.invalidateQueries({ queryKey: devQueryKeys.apps })
    },
  })
}

export function useUpdateAppDomainsMutation(appId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (allowedDomains: string[]) =>
      developerApi.updateDomains(appId, allowedDomains),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: devQueryKeys.app(appId) })
    },
  })
}

export function useUpdateAppRedirectsMutation(appId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (redirectUrls: string[]) =>
      developerApi.updateRedirects(appId, redirectUrls),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: devQueryKeys.app(appId) })
    },
  })
}

export function useDeleteAppMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (appId: string) => developerApi.deleteApplication(appId),
    onSuccess: (_res, appId) => {
      void queryClient.cancelQueries({ queryKey: devQueryKeys.app(appId) })
      queryClient.removeQueries({ queryKey: devQueryKeys.app(appId) })
      void queryClient.invalidateQueries({ queryKey: devQueryKeys.apps })
    },
  })
}

export function useAppKeysQuery(appId: string, enabled = true) {
  return useQuery({
    queryKey: devQueryKeys.keys(appId),
    queryFn: async () => {
      const res = await developerApi.listApiKeys(appId)
      return res.data.apiKeys
    },
    enabled: Boolean(appId) && enabled,
  })
}

export function useCreateApiKeyMutation(appId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      name: string
      keyType: ApiKeyType
      scopes: ApiKeyScope[]
      expiresInDays?: number | null
    }) => developerApi.createApiKey(appId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: devQueryKeys.keys(appId) })
    },
  })
}

export function useRotateApiKeyMutation(appId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (keyId: string) => developerApi.rotateApiKey(appId, keyId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: devQueryKeys.keys(appId) })
    },
  })
}

export function useRevokeApiKeyMutation(appId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (keyId: string) => developerApi.revokeApiKey(appId, keyId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: devQueryKeys.keys(appId) })
    },
  })
}

export function useAppAnalyticsQuery(
  appId: string,
  range: "24h" | "7d" | "30d",
  enabled = true,
) {
  return useQuery({
    queryKey: devQueryKeys.analytics(appId, range),
    queryFn: async () => {
      const res = await developerApi.getAnalytics(appId, range)
      return res.data.analytics
    },
    enabled: Boolean(appId) && enabled,
  })
}

export function useAppEventsQuery(
  appId: string,
  page: number,
  status?: string,
  search?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: devQueryKeys.events(appId, page, status, search),
    queryFn: async () => {
      const res = await developerApi.listEvents(appId, {
        page,
        limit: 15,
        ...(status && status !== "all"
          ? { status: status as AppAuthEventStatus }
          : {}),
        ...(search?.trim() ? { search: search.trim() } : {}),
      })
      return res.data
    },
    enabled: Boolean(appId) && enabled,
  })
}
