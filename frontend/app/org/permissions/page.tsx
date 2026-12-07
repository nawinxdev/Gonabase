"use client"

import * as React from "react"
import { toast } from "sonner"
import { KeyRoundIcon, LockIcon, SaveIcon } from "lucide-react"
import { ApiClientError } from "@/lib/api"
import {
  useActiveOrganization,
  useOrgPermissionsQuery,
  useUpdateRolePermissionsMutation,
} from "@/hooks/use-organization-queries"
import type { ConfigurableOrgRole, OrgPermission } from "@/types/auth"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { NoOrgEmptyState } from "@/components/organizations/no-org-empty-state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const PERMISSION_LABELS: Record<OrgPermission, { label: string; group: string }> = {
  "org:read": { label: "View organization details", group: "Organization" },
  "org:update": { label: "Edit organization settings", group: "Organization" },
  "org:delete": { label: "Delete organization", group: "Organization" },
  "org:members:read": { label: "View organization members", group: "Members" },
  "org:members:invite": { label: "Invite, resend & revoke members", group: "Members" },
  "org:members:remove": { label: "Remove organization members", group: "Members" },
  "org:roles:assign": { label: "Assign member roles", group: "Access Control" },
  "org:permissions:manage": {
    label: "Customize role permissions",
    group: "Access Control",
  },
  "org:owner:transfer": { label: "Transfer ownership", group: "Access Control" },
  "org:activity:read": { label: "View activity history", group: "Audit" },
}

const EDITABLE_ROLES: ConfigurableOrgRole[] = ["admin", "member", "viewer"]
const OWNER_ONLY_PERMISSIONS = new Set<OrgPermission>([
  "org:delete",
  "org:owner:transfer",
])

function OrgPermissionsContent({ orgId }: { orgId: string }) {
  const { activeSummary, hasPermission } = useActiveOrganization(true)
  const matrixQuery = useOrgPermissionsQuery(orgId)
  const updateMutation = useUpdateRolePermissionsMutation(orgId)

  const canManage = hasPermission("org:permissions:manage")
  const [draftOverrides, setDraftOverrides] = React.useState<
    Partial<Record<ConfigurableOrgRole, OrgPermission[]>>
  >({})

  const getRolePerms = React.useCallback(
    (role: ConfigurableOrgRole): OrgPermission[] =>
      draftOverrides[role] ?? matrixQuery.data?.roles[role] ?? [],
    [draftOverrides, matrixQuery.data],
  )

  function togglePermission(role: ConfigurableOrgRole, perm: OrgPermission) {
    if (!canManage) return
    const current = new Set(getRolePerms(role))
    if (current.has(perm)) {
      current.delete(perm)
    } else {
      current.add(perm)
    }
    setDraftOverrides((prev) => ({ ...prev, [role]: Array.from(current) }))
  }

  async function saveRole(role: ConfigurableOrgRole) {
    try {
      await updateMutation.mutateAsync({
        role,
        permissions: getRolePerms(role),
      })
      setDraftOverrides((prev) => {
        const next = { ...prev }
        delete next[role]
        return next
      })
      toast.success(`Updated ${role} permissions.`)
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to update permissions.",
      )
    }
  }

  if (matrixQuery.isLoading || !matrixQuery.data) {
    return <Skeleton className="h-80 w-full rounded-xl" />
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <KeyRoundIcon className="size-4 text-primary" aria-hidden="true" />
              Organization permission matrix
            </CardTitle>
            <CardDescription>
              Permissions for{" "}
              <strong className="text-foreground">
                {activeSummary?.organization.name}
              </strong>
              . Owner permissions are locked to full access.
            </CardDescription>
          </div>
          {!canManage && (
            <Badge variant="outline">
              <LockIcon data-icon="inline-start" aria-hidden="true" />
              Read-only
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Permission</TableHead>
              <TableHead className="text-center">Owner</TableHead>
              {EDITABLE_ROLES.map((role) => (
                <TableHead key={role} className="text-center capitalize">
                  <div className="flex flex-col items-center gap-1">
                    <span>{role}</span>
                    {canManage && draftOverrides[role] !== undefined && (
                      <Button
                        size="xs"
                        variant="default"
                        onClick={() => void saveRole(role)}
                        disabled={updateMutation.isPending}
                      >
                        {updateMutation.isPending ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <SaveIcon data-icon="inline-start" aria-hidden="true" />
                        )}
                        Save
                      </Button>
                    )}
                  </div>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>

          <TableBody>
            {matrixQuery.data.allPermissions.map((perm) => {
              const info = PERMISSION_LABELS[perm] ?? { label: perm, group: "General" }
              return (
                <TableRow key={perm}>
                  <TableCell>
                    <div className="font-medium text-sm">{info.label}</div>
                    <div className="text-xs text-muted-foreground font-mono">
                      {perm}
                    </div>
                  </TableCell>

                  <TableCell className="text-center">
                    <div className="flex justify-center">
                      <Checkbox
                        checked
                        disabled
                        aria-label={`${perm} for owner (locked)`}
                      />
                    </div>
                  </TableCell>

                  {EDITABLE_ROLES.map((role) => {
                    const isOwnerOnly = OWNER_ONLY_PERMISSIONS.has(perm)
                    return (
                      <TableCell key={role} className="text-center">
                        <div className="flex justify-center">
                          <Checkbox
                            checked={!isOwnerOnly && getRolePerms(role).includes(perm)}
                            disabled={
                              isOwnerOnly || !canManage || updateMutation.isPending
                            }
                            onCheckedChange={() => togglePermission(role, perm)}
                            aria-label={`${perm} for ${role}${isOwnerOnly ? " (owner only)" : ""}`}
                          />
                        </div>
                      </TableCell>
                    )
                  })}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

export default function OrgPermissionsPage() {
  const { activeOrgId, isLoading } = useActiveOrganization(true)

  return (
    <WorkspaceShell
      section="Organization"
      title="Role Permissions"
      description="Customize organization-specific permissions for each member role."
    >
      {isLoading ? (
        <Skeleton className="h-72 w-full rounded-xl" />
      ) : activeOrgId ? (
        <OrgPermissionsContent orgId={activeOrgId} />
      ) : (
        <NoOrgEmptyState />
      )}
    </WorkspaceShell>
  )
}
