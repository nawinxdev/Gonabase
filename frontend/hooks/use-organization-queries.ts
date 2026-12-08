"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { invitationApi, orgApi, setAccessToken } from "@/lib/api"
import type {
  ConfigurableOrgRole,
  MetadataMap,
  OrgPermission,
} from "@/types/auth"

export const orgQueryKeys = {
  myOrganizations: ["orgs", "mine"] as const,
  members: (orgId: string) => ["orgs", orgId, "members"] as const,
  invitations: (orgId: string) => ["orgs", orgId, "invitations"] as const,
  permissions: (orgId: string) => ["orgs", orgId, "permissions"] as const,
  activity: (orgId: string, page: number, action?: string) =>
    ["orgs", orgId, "activity", page, action ?? "all"] as const,
  myPendingInvitations: ["invitations", "me"] as const,
}

export function useMyOrganizationsQuery(enabled = true) {
  return useQuery({
    queryKey: orgQueryKeys.myOrganizations,
    queryFn: async () => {
      const res = await orgApi.listMyOrganizations()
      return res.data
    },
    enabled,
    staleTime: 30 * 1000,
  })
}

export function useActiveOrganization(enabled = true) {
  const query = useMyOrganizationsQuery(enabled)
  const organizations = React.useMemo(
    () => query.data?.organizations ?? [],
    [query.data?.organizations],
  )
  const activeOrgId = query.data?.activeOrganizationId ?? null

  const activeSummary = React.useMemo(() => {
    if (!organizations.length) return null
    if (activeOrgId) {
      return (
        organizations.find((o) => o.organization.id === activeOrgId) ??
        organizations[0] ??
        null
      )
    }
    return organizations[0] ?? null
  }, [organizations, activeOrgId])

  const hasPermission = React.useCallback(
    (perm: OrgPermission) => {
      if (!activeSummary) return false
      return activeSummary.permissions.includes(perm)
    },
    [activeSummary],
  )

  return {
    ...query,
    organizations,
    activeOrgId: activeSummary?.organization.id ?? null,
    activeSummary,
    hasPermission,
  }
}

export function useCreateOrganizationMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { name: string; slug?: string; logoUrl?: string | null }) =>
      orgApi.createOrganization(payload),
    onSuccess: (res) => {
      setAccessToken(res.data.accessToken)
      void queryClient.invalidateQueries({ queryKey: ["orgs"] })
    },
  })
}

export function useSwitchOrganizationMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (orgId: string) => orgApi.switchOrganization(orgId),
    onSuccess: (res) => {
      setAccessToken(res.data.accessToken)
      void queryClient.invalidateQueries({ queryKey: ["orgs"] })
    },
  })
}

export function useUpdateOrganizationMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      name?: string
      slug?: string
      logoUrl?: string | null
      metadata?: MetadataMap
    }) => orgApi.updateOrganization(orgId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["orgs"] })
    },
  })
}

export function useDeleteOrganizationMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => orgApi.deleteOrganization(orgId),
    onSuccess: (res) => {
      setAccessToken(res.data.accessToken)
      void queryClient.cancelQueries({ queryKey: ["orgs", orgId] })
      queryClient.removeQueries({ queryKey: ["orgs", orgId] })
      void queryClient.invalidateQueries({ queryKey: orgQueryKeys.myOrganizations })
    },
  })
}

export function useOrgMembersQuery(orgId: string | null) {
  return useQuery({
    queryKey: orgQueryKeys.members(orgId ?? ""),
    queryFn: async () => {
      const res = await orgApi.listMembers(orgId!)
      return res.data.members
    },
    enabled: Boolean(orgId),
  })
}

export function useUpdateMemberRoleMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { memberId: string; role: ConfigurableOrgRole }) =>
      orgApi.updateMemberRole(orgId, payload.memberId, payload.role),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: orgQueryKeys.members(orgId) })
      void queryClient.invalidateQueries({ queryKey: orgQueryKeys.activity(orgId, 1) })
    },
  })
}

export function useRemoveMemberMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (memberId: string) => orgApi.removeMember(orgId, memberId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["orgs"] })
    },
  })
}

export function useLeaveOrganizationMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => orgApi.leaveOrganization(orgId),
    onSuccess: (res) => {
      setAccessToken(res.data.accessToken)
      void queryClient.invalidateQueries({ queryKey: ["orgs"] })
    },
  })
}

export function useTransferOwnershipMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { targetMemberId: string; fallbackRole: "admin" | "member" }) =>
      orgApi.transferOwnership(orgId, payload),
    onSuccess: (res) => {
      setAccessToken(res.data.accessToken)
      void queryClient.invalidateQueries({ queryKey: ["orgs"] })
    },
  })
}

export function useOrgInvitationsQuery(orgId: string | null, enabled = true) {
  return useQuery({
    queryKey: orgQueryKeys.invitations(orgId ?? ""),
    queryFn: async () => {
      const res = await orgApi.listOrgInvitations(orgId!)
      return res.data.invitations
    },
    enabled: Boolean(orgId) && enabled,
  })
}

export function useInviteMemberMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { email: string; role: ConfigurableOrgRole }) =>
      orgApi.inviteMember(orgId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: orgQueryKeys.invitations(orgId) })
      void queryClient.invalidateQueries({ queryKey: orgQueryKeys.activity(orgId, 1) })
    },
  })
}

export function useResendInvitationMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (invitationId: string) => orgApi.resendInvitation(orgId, invitationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: orgQueryKeys.invitations(orgId) })
    },
  })
}

export function useRevokeInvitationMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (invitationId: string) => orgApi.revokeInvitation(orgId, invitationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: orgQueryKeys.invitations(orgId) })
    },
  })
}

export function useOrgPermissionsQuery(orgId: string | null) {
  return useQuery({
    queryKey: orgQueryKeys.permissions(orgId ?? ""),
    queryFn: async () => {
      const res = await orgApi.getPermissionMatrix(orgId!)
      return res.data
    },
    enabled: Boolean(orgId),
  })
}

export function useUpdateRolePermissionsMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { role: ConfigurableOrgRole; permissions: OrgPermission[] }) =>
      orgApi.updateRolePermissions(orgId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["orgs"] })
    },
  })
}

export function useOrgActivityQuery(
  orgId: string | null,
  page: number,
  action?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: orgQueryKeys.activity(orgId ?? "", page, action),
    queryFn: async () => {
      const res = await orgApi.listActivity(orgId!, {
        page,
        limit: 15,
        ...(action && action !== "all" ? { action } : {}),
      })
      return res.data
    },
    enabled: Boolean(orgId) && enabled,
  })
}

export function useMyPendingInvitationsQuery(enabled = true) {
  return useQuery({
    queryKey: orgQueryKeys.myPendingInvitations,
    queryFn: async () => {
      const res = await invitationApi.listMyInvitations()
      return res.data.invitations
    },
    enabled,
    staleTime: 30 * 1000,
  })
}

export function useAcceptInvitationMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { token?: string; invitationId?: string }) =>
      invitationApi.acceptInvitation(payload),
    onSuccess: (res) => {
      setAccessToken(res.data.accessToken)
      void queryClient.invalidateQueries({ queryKey: ["orgs"] })
      void queryClient.invalidateQueries({ queryKey: orgQueryKeys.myPendingInvitations })
    },
  })
}

export function useRejectInvitationMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { token?: string; invitationId?: string }) =>
      invitationApi.rejectInvitation(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: orgQueryKeys.myPendingInvitations })
    },
  })
}
