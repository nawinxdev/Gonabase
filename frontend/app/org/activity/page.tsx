"use client"

import * as React from "react"
import { ActivityIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import {
  useActiveOrganization,
  useOrgActivityQuery,
} from "@/hooks/use-organization-queries"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { formatDateTime } from "@/components/dashboard/format"
import { NoOrgEmptyState } from "@/components/organizations/no-org-empty-state"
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

const ACTION_OPTIONS = [
  { value: "all", label: "All events" },
  { value: "org.created", label: "Organization created" },
  { value: "org.updated", label: "Organization updated" },
  { value: "member.invited", label: "Member invited" },
  { value: "invitation.accepted", label: "Invitation accepted" },
  { value: "invitation.rejected", label: "Invitation rejected" },
  { value: "invitation.revoked", label: "Invitation revoked" },
  { value: "member.role_updated", label: "Role updated" },
  { value: "member.removed", label: "Member removed" },
  { value: "member.left", label: "Member left" },
  { value: "owner.transferred", label: "Ownership transferred" },
  { value: "permissions.updated", label: "Permissions updated" },
]

function OrgActivityContent({ orgId }: { orgId: string }) {
  const { activeSummary, hasPermission } = useActiveOrganization(true)
  const [page, setPage] = React.useState(1)
  const [action, setAction] = React.useState("all")

  const canReadActivity = hasPermission("org:activity:read")
  const query = useOrgActivityQuery(orgId, page, action, canReadActivity)

  if (!canReadActivity) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Access restricted</CardTitle>
          <CardDescription>
            Your current role does not have permission to view organization activity
            history.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const items = query.data?.items ?? []
  const totalPages = query.data?.totalPages ?? 1

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ActivityIcon className="size-4 text-primary" aria-hidden="true" />
              Activity history
            </CardTitle>
            <CardDescription>
              Audit log for{" "}
              <strong className="text-foreground">
                {activeSummary?.organization.name}
              </strong>
              .
            </CardDescription>
          </div>

          <Select
            value={action}
            onValueChange={(v) => {
              setAction(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-52" aria-label="Filter by activity action">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACTION_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent>
        {query.isLoading ? (
          <Skeleton className="h-60 w-full" />
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No activity events found for this filter.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>Timestamp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((log) => (
                <TableRow key={log.id}>
                  <TableCell>
                    <Badge variant="secondary" className="font-mono text-xs">
                      {log.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">
                    {log.actorName || log.actorEmail || "System"}
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground font-mono">
                    {Object.keys(log.metadata).length > 0
                      ? JSON.stringify(log.metadata)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {log.ipAddress || "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(log.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <CardFooter className="flex items-center justify-between border-t pt-4">
        <span className="text-xs text-muted-foreground">
          Page {page} of {totalPages} ({query.data?.total ?? 0} total events)
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeftIcon data-icon="inline-start" aria-hidden="true" />
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            Next
            <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
          </Button>
        </div>
      </CardFooter>
    </Card>
  )
}

export default function OrgActivityPage() {
  const { activeOrgId, isLoading } = useActiveOrganization(true)

  return (
    <WorkspaceShell
      section="Organization"
      title="Activity History"
      description="Inspect tenant-level membership, role, permission, and ownership events."
    >
      {isLoading ? (
        <Skeleton className="h-72 w-full rounded-xl" />
      ) : activeOrgId ? (
        <OrgActivityContent orgId={activeOrgId} />
      ) : (
        <NoOrgEmptyState />
      )}
    </WorkspaceShell>
  )
}
