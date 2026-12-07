"use client"

import * as React from "react"
import { toast } from "sonner"
import {
  MailPlusIcon,
  RefreshCwIcon,
  Trash2Icon,
  UserMinusIcon,
  UsersIcon,
} from "lucide-react"
import { ApiClientError } from "@/lib/api"
import { useAuth } from "@/context/auth-context"
import {
  useActiveOrganization,
  useOrgInvitationsQuery,
  useOrgMembersQuery,
  useRemoveMemberMutation,
  useResendInvitationMutation,
  useRevokeInvitationMutation,
  useUpdateMemberRoleMutation,
} from "@/hooks/use-organization-queries"
import type { ConfigurableOrgRole } from "@/types/auth"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { formatDateTime } from "@/components/dashboard/format"
import { InviteMemberDialog } from "@/components/organizations/invite-member-dialog"
import { NoOrgEmptyState } from "@/components/organizations/no-org-empty-state"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

function OrgMembersContent({ orgId }: { orgId: string }) {
  const { user } = useAuth()
  const { activeSummary, hasPermission } = useActiveOrganization(true)
  const [inviteOpen, setInviteOpen] = React.useState(false)

  const canInvite = hasPermission("org:members:invite")
  const canAssignRoles = hasPermission("org:roles:assign")
  const canRemove = hasPermission("org:members:remove")

  const membersQuery = useOrgMembersQuery(orgId)
  const invitationsQuery = useOrgInvitationsQuery(orgId, canInvite)
  const updateRoleMutation = useUpdateMemberRoleMutation(orgId)
  const removeMemberMutation = useRemoveMemberMutation(orgId)
  const resendMutation = useResendInvitationMutation(orgId)
  const revokeMutation = useRevokeInvitationMutation(orgId)

  const orgName = activeSummary?.organization.name ?? "Organization"
  const actorRole = activeSummary?.role ?? "viewer"
  const members = membersQuery.data ?? []
  const invitations = invitationsQuery.data ?? []

  async function handleRoleChange(memberId: string, role: ConfigurableOrgRole) {
    try {
      await updateRoleMutation.mutateAsync({ memberId, role })
      toast.success("Member role updated.")
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to update role.",
      )
    }
  }

  async function handleRemoveMember(memberId: string, email: string) {
    try {
      await removeMemberMutation.mutateAsync(memberId)
      toast.success(`Removed ${email} from ${orgName}.`)
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to remove member.",
      )
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <UsersIcon className="size-4" aria-hidden="true" />
          <span>
            {members.length} active member{members.length === 1 ? "" : "s"} in{" "}
            <strong className="text-foreground">{orgName}</strong>
          </span>
        </div>

        {canInvite && (
          <Button onClick={() => setInviteOpen(true)}>
            <MailPlusIcon data-icon="inline-start" aria-hidden="true" />
            Invite member
          </Button>
        )}
      </div>

      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">Members ({members.length})</TabsTrigger>
          {canInvite && (
            <TabsTrigger value="invitations">
              Invitations ({invitations.filter((i) => i.status === "pending").length})
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="members" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Organization members</CardTitle>
              <CardDescription>
                Assign roles or remove members from {orgName}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {membersQuery.isLoading ? (
                <Skeleton className="h-40 w-full" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {members.map((m) => {
                      const isSelf = m.userId === user?.id
                      const isTargetOwner = m.role === "owner"
                      const canEditThisRole =
                        canAssignRoles &&
                        !isTargetOwner &&
                        (actorRole === "owner" || m.role !== "admin")
                      const canRemoveThisMember =
                        canRemove &&
                        !isTargetOwner &&
                        !isSelf &&
                        (actorRole === "owner" || m.role !== "admin")

                      return (
                        <TableRow key={m.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar className="size-8">
                                {m.avatarUrl && (
                                  <AvatarImage src={m.avatarUrl} alt={m.name || m.email} />
                                )}
                                <AvatarFallback className="text-xs">
                                  {(m.name || m.email).slice(0, 2).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 font-medium">
                                  <span className="truncate">{m.name || m.email}</span>
                                  {isSelf && (
                                    <Badge variant="outline" className="text-[10px]">
                                      You
                                    </Badge>
                                  )}
                                </div>
                                <p className="truncate text-xs text-muted-foreground">
                                  {m.email}
                                </p>
                              </div>
                            </div>
                          </TableCell>

                          <TableCell>
                            {canEditThisRole ? (
                              <Select
                                value={m.role}
                                onValueChange={(v) =>
                                  void handleRoleChange(m.id, v as ConfigurableOrgRole)
                                }
                                disabled={updateRoleMutation.isPending}
                              >
                                <SelectTrigger className="w-32" aria-label={`Role for ${m.email}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {actorRole === "owner" && (
                                    <SelectItem value="admin">Admin</SelectItem>
                                  )}
                                  <SelectItem value="member">Member</SelectItem>
                                  <SelectItem value="viewer">Viewer</SelectItem>
                                </SelectContent>
                              </Select>
                            ) : (
                              <Badge
                                variant={isTargetOwner ? "default" : "secondary"}
                                className="capitalize"
                              >
                                {m.role}
                              </Badge>
                            )}
                          </TableCell>

                          <TableCell className="text-sm text-muted-foreground">
                            {formatDateTime(m.joinedAt)}
                          </TableCell>

                          <TableCell className="text-right">
                            {canRemoveThisMember && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Remove ${m.email}`}
                                  >
                                    <UserMinusIcon className="size-4 text-destructive" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Remove member?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      {m.email} will immediately lose access to {orgName}.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction
                                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                      onClick={() => void handleRemoveMember(m.id, m.email)}
                                    >
                                      Remove member
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {canInvite && (
          <TabsContent value="invitations" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>Email invitations</CardTitle>
                <CardDescription>
                  Track pending, accepted, rejected, and revoked invitations.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {invitationsQuery.isLoading ? (
                  <Skeleton className="h-36 w-full" />
                ) : invitations.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No invitations sent yet.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Email</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Expires</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invitations.map((inv) => (
                        <TableRow key={inv.id}>
                          <TableCell className="font-medium">{inv.email}</TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="capitalize">
                              {inv.role}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                inv.status === "pending"
                                  ? "default"
                                  : inv.status === "accepted"
                                    ? "secondary"
                                    : "outline"
                              }
                              className="capitalize"
                            >
                              {inv.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {formatDateTime(inv.expiresAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            {inv.status === "pending" && (
                              <div className="flex justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={
                                    resendMutation.isPending || revokeMutation.isPending
                                  }
                                  aria-label={`Resend invitation to ${inv.email}`}
                                  onClick={() =>
                                    void resendMutation
                                      .mutateAsync(inv.id)
                                      .then(() => toast.success("Invitation resent."))
                                      .catch((e) =>
                                        toast.error(
                                          e instanceof ApiClientError
                                            ? e.message
                                            : "Resend failed.",
                                        ),
                                      )
                                  }
                                >
                                  <RefreshCwIcon className="size-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={
                                    resendMutation.isPending || revokeMutation.isPending
                                  }
                                  aria-label={`Revoke invitation for ${inv.email}`}
                                  onClick={() =>
                                    void revokeMutation
                                      .mutateAsync(inv.id)
                                      .then(() => toast.success("Invitation revoked."))
                                      .catch((e) =>
                                        toast.error(
                                          e instanceof ApiClientError
                                            ? e.message
                                            : "Revoke failed.",
                                        ),
                                      )
                                  }
                                >
                                  <Trash2Icon className="size-4 text-destructive" />
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      <InviteMemberDialog
        orgId={orgId}
        orgName={orgName}
        open={inviteOpen}
        onOpenChange={setInviteOpen}
      />
    </div>
  )
}

export default function OrgMembersPage() {
  const { activeOrgId, isLoading } = useActiveOrganization(true)

  return (
    <WorkspaceShell
      section="Organization"
      title="Members & Invitations"
      description="Invite teammates via email, assign organization roles, and manage access."
    >
      {isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : activeOrgId ? (
        <OrgMembersContent orgId={activeOrgId} />
      ) : (
        <NoOrgEmptyState />
      )}
    </WorkspaceShell>
  )
}
