"use client"

import * as React from "react"
import {
  CheckCircle2Icon,
  HistoryIcon,
  RefreshCwIcon,
  ShieldAlertIcon,
  XCircleIcon,
} from "lucide-react"
import {
  formatAuthMethod,
  formatDateTime,
  formatEventType,
  getStatusBadgeVariant,
} from "@/components/dashboard/format"
import { useLoginHistoryQuery } from "@/hooks/use-auth-queries"
import type { LoginHistoryStatus } from "@/types/auth"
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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

interface LoginHistoryTabProps {
  enabled: boolean
}

export function LoginHistoryTab({ enabled }: LoginHistoryTabProps) {
  const [page, setPage] = React.useState(1)
  const [statusFilter, setStatusFilter] = React.useState<"all" | LoginHistoryStatus>(
    "all",
  )

  const historyQuery = useLoginHistoryQuery(
    enabled,
    page,
    statusFilter === "all" ? undefined : statusFilter,
  )

  function handleFilterChange(val: string) {
    if (!val) return
    setStatusFilter(val as "all" | LoginHistoryStatus)
    setPage(1)
  }

  const data = historyQuery.data
  const items = data?.items ?? []

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <CardTitle>Login history</CardTitle>
          <CardDescription>
            Security audit trail of sign-ins, failed attempts, MFA verifications, and
            linked providers.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={statusFilter}
            onValueChange={handleFilterChange}
            aria-label="Filter login history by status"
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="success">Success</ToggleGroupItem>
            <ToggleGroupItem value="failed">Failed</ToggleGroupItem>
            <ToggleGroupItem value="blocked">Blocked</ToggleGroupItem>
          </ToggleGroup>

          <Button
            variant="outline"
            size="sm"
            onClick={() => void historyQuery.refetch()}
            disabled={historyQuery.isFetching}
          >
            <RefreshCwIcon data-icon="inline-start" />
            Refresh
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {historyQuery.isLoading ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : items.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HistoryIcon />
              </EmptyMedia>
              <EmptyTitle>No login activity recorded</EmptyTitle>
              <EmptyDescription>
                Authentication events matching your selected filter will appear here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Device</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">
                    <div className="flex flex-col">
                      <span>{formatEventType(item.eventType)}</span>
                      {item.failureReason && (
                        <span className="text-xs font-normal text-muted-foreground">
                          {item.failureReason}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {formatAuthMethod(item.authMethod)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={getStatusBadgeVariant(item.status)}>
                      {item.status === "success" ? (
                        <CheckCircle2Icon data-icon="inline-start" />
                      ) : item.status === "failed" || item.status === "blocked" ? (
                        <XCircleIcon data-icon="inline-start" />
                      ) : (
                        <ShieldAlertIcon data-icon="inline-start" />
                      )}
                      {item.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {item.browser && item.os
                      ? `${item.browser} · ${item.os}`
                      : item.browser || item.os || item.deviceType || "Unknown"}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {item.ipAddress || "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(item.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {data && data.totalPages > 1 && (
        <CardFooter className="flex items-center justify-between border-t pt-4">
          <span className="text-xs text-muted-foreground">
            Page {data.page} of {data.totalPages} ({data.total} events)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </CardFooter>
      )}
    </Card>
  )
}
