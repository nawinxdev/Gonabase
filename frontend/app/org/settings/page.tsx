"use client"

import * as React from "react"
import { toast } from "sonner"
import {
  AlertTriangleIcon,
  Building2Icon,
  CrownIcon,
  LogOutIcon,
  SaveIcon,
  Trash2Icon,
} from "lucide-react"
import { ApiClientError } from "@/lib/api"
import { useAuth } from "@/context/auth-context"
import {
  useActiveOrganization,
  useDeleteOrganizationMutation,
  useLeaveOrganizationMutation,
  useOrgMembersQuery,
  useTransferOwnershipMutation,
  useUpdateOrganizationMutation,
} from "@/hooks/use-organization-queries"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { formatDateTime } from "@/components/dashboard/format"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

function OrgSettingsContent({ orgId }: { orgId: string }) {
  const { user } = useAuth()
  const { activeSummary, hasPermission } = useActiveOrganization(true)
  const membersQuery = useOrgMembersQuery(orgId)

  const updateMutation = useUpdateOrganizationMutation(orgId)
  const deleteMutation = useDeleteOrganizationMutation(orgId)
  const leaveMutation = useLeaveOrganizationMutation(orgId)
  const transferMutation = useTransferOwnershipMutation(orgId)

  const org = activeSummary?.organization
  const [nameDraft, setNameDraft] = React.useState<string | null>(null)
  const [slugDraft, setSlugDraft] = React.useState<string | null>(null)
  const [targetMemberId, setTargetMemberId] = React.useState("")
  const [fallbackRole, setFallbackRole] = React.useState<"admin" | "member">("admin")

  const name = nameDraft ?? org?.name ?? ""
  const slug = slugDraft ?? org?.slug ?? ""

  if (!org || !activeSummary) return null

  const canUpdate = hasPermission("org:update")
  const canDelete = hasPermission("org:delete")
  const canTransfer = hasPermission("org:owner:transfer")
  const isOwner = activeSummary.role === "owner"

  const transferableMembers = (membersQuery.data ?? []).filter(
    (m) => m.userId !== user?.id && m.role !== "owner",
  )

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    try {
      await updateMutation.mutateAsync({
        name: name.trim(),
        slug: slug.trim(),
      })
      setNameDraft(null)
      setSlugDraft(null)
      toast.success("Organization settings saved.")
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to update organization.",
      )
    }
  }

  async function handleTransferOwnership() {
    if (!targetMemberId) {
      toast.error("Select a member to transfer ownership to.")
      return
    }
    try {
      await transferMutation.mutateAsync({ targetMemberId, fallbackRole })
      toast.success("Organization ownership transferred.")
      setTargetMemberId("")
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to transfer ownership.",
      )
    }
  }

  async function handleLeave() {
    try {
      await leaveMutation.mutateAsync()
      toast.success(`Left ${org!.name}.`)
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not leave organization.",
      )
    }
  }

  async function handleDelete() {
    try {
      await deleteMutation.mutateAsync()
      toast.success(`Deleted ${org!.name}.`)
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not delete organization.",
      )
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Building2Icon className="size-4 text-primary" aria-hidden="true" />
                General details
              </CardTitle>
              <CardDescription>
                Manage your organization identity, workspace slug, and membership summary.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="capitalize">
                Role: {activeSummary.role}
              </Badge>
              <Badge variant="outline">
                {activeSummary.memberCount} member
                {activeSummary.memberCount === 1 ? "" : "s"}
              </Badge>
            </div>
          </div>
        </CardHeader>

        <form onSubmit={(e) => void handleSave(e)}>
          <CardContent className="space-y-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="org-name">Organization name</FieldLabel>
                <Input
                  id="org-name"
                  value={name}
                  onChange={(e) => setNameDraft(e.target.value)}
                  disabled={!canUpdate}
                  required
                  minLength={2}
                  maxLength={100}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="org-slug">Workspace slug</FieldLabel>
                <Input
                  id="org-slug"
                  value={slug}
                  onChange={(e) => setSlugDraft(e.target.value.toLowerCase())}
                  disabled={!canUpdate}
                  required
                  pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
                  maxLength={64}
                />
                <FieldDescription>
                  Created {formatDateTime(org.createdAt)}.
                </FieldDescription>
              </Field>
            </FieldGroup>
          </CardContent>

          {canUpdate && (
            <CardFooter className="border-t pt-4">
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <SaveIcon data-icon="inline-start" aria-hidden="true" />
                )}
                Save changes
              </Button>
            </CardFooter>
          )}
        </form>
      </Card>

      {canTransfer && isOwner && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CrownIcon className="size-4 text-primary" aria-hidden="true" />
              Ownership management
            </CardTitle>
            <CardDescription>
              Transfer primary ownership to another active member of this organization.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="transfer-member">New owner</FieldLabel>
              <Select value={targetMemberId} onValueChange={setTargetMemberId}>
                <SelectTrigger id="transfer-member">
                  <SelectValue placeholder="Select a member..." />
                </SelectTrigger>
                <SelectContent>
                  {transferableMembers.length === 0 ? (
                    <SelectItem value="__none" disabled>
                      No other members available
                    </SelectItem>
                  ) : (
                    transferableMembers.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name ? `${m.name} (${m.email})` : m.email}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="fallback-role">Your role after transfer</FieldLabel>
              <Select
                value={fallbackRole}
                onValueChange={(v) => setFallbackRole(v as "admin" | "member")}
              >
                <SelectTrigger id="fallback-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="member">Member</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </CardContent>
          <CardFooter className="border-t pt-4">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  disabled={!targetMemberId || transferMutation.isPending}
                >
                  Transfer ownership
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Transfer organization ownership?</AlertDialogTitle>
                  <AlertDialogDescription>
                    You will immediately be moved to the {fallbackRole} role, and the
                    selected member will gain full owner control over {org.name}.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void handleTransferOwnership()}>
                    Confirm transfer
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardFooter>
        </Card>
      )}

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangleIcon className="size-4" aria-hidden="true" />
            Danger zone
          </CardTitle>
          <CardDescription>
            Leave this organization or permanently delete it and all member associations.
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex flex-wrap gap-3 border-t pt-4">
          {!isOwner && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" disabled={leaveMutation.isPending}>
                  <LogOutIcon data-icon="inline-start" aria-hidden="true" />
                  Leave organization
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Leave {org.name}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    You will lose access to this organization unless invited again.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void handleLeave()}>
                    Leave organization
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}

          {canDelete && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" disabled={deleteMutation.isPending}>
                  <Trash2Icon data-icon="inline-start" aria-hidden="true" />
                  Delete organization
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete {org.name}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This permanently deletes the organization, all memberships, pending
                    invitations, and activity logs. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={() => void handleDelete()}
                  >
                    Delete permanently
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </CardFooter>
      </Card>
    </div>
  )
}

export default function OrgSettingsPage() {
  const { activeOrgId, isLoading } = useActiveOrganization(true)

  return (
    <WorkspaceShell
      section="Organization"
      title="Overview & Settings"
      description="Configure your active tenant workspace, ownership, and lifecycle."
    >
      {isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : activeOrgId ? (
        <OrgSettingsContent orgId={activeOrgId} />
      ) : (
        <NoOrgEmptyState />
      )}
    </WorkspaceShell>
  )
}
