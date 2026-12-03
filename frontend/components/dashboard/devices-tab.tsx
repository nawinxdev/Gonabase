"use client"

import * as React from "react"
import { toast } from "sonner"
import {
  LaptopIcon,
  MonitorIcon,
  RefreshCwIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  TabletIcon,
  Trash2Icon,
} from "lucide-react"
import { formatAuthMethod, formatDateTime } from "@/components/dashboard/format"
import {
  useLogoutAllMutation,
  useLogoutMutation,
  useRevokeOtherSessionsMutation,
  useSessionsQuery,
  useTerminateSessionMutation,
} from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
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
import { Spinner } from "@/components/ui/spinner"

function DeviceIcon({ deviceType }: { deviceType: string | null }) {
  if (deviceType === "mobile") {
    return <SmartphoneIcon className="size-4" aria-hidden="true" />
  }
  if (deviceType === "tablet") {
    return <TabletIcon className="size-4" aria-hidden="true" />
  }
  if (deviceType === "desktop") {
    return <LaptopIcon className="size-4" aria-hidden="true" />
  }
  return <MonitorIcon className="size-4" aria-hidden="true" />
}

interface DevicesTabProps {
  enabled: boolean
  onSignedOut: () => void
}

export function DevicesTab({ enabled, onSignedOut }: DevicesTabProps) {
  const sessionsQuery = useSessionsQuery(enabled)
  const terminateMutation = useTerminateSessionMutation()
  const revokeOthersMutation = useRevokeOtherSessionsMutation()
  const logoutAllMutation = useLogoutAllMutation()
  const logoutMutation = useLogoutMutation()

  const [revokingId, setRevokingId] = React.useState<string | null>(null)

  async function handleTerminateSession(targetId: string, isCurrent: boolean) {
    setRevokingId(targetId)
    try {
      await terminateMutation.mutateAsync(targetId)
      if (isCurrent) {
        toast.success("Current session terminated.")
        await logoutMutation.mutateAsync()
        onSignedOut()
        return
      }
      toast.success("Device session revoked.")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not revoke session."
      toast.error(message)
    } finally {
      setRevokingId(null)
    }
  }

  async function handleRevokeOthers() {
    try {
      const res = await revokeOthersMutation.mutateAsync()
      const count = res.data.revokedSessions
      toast.success(
        `Signed out ${count} other ${count === 1 ? "device" : "devices"}.`,
      )
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Could not sign out other devices."
      toast.error(message)
    }
  }

  async function handleSignOutAll() {
    try {
      const res = await logoutAllMutation.mutateAsync()
      const count = res.data.revokedSessions
      toast.success(
        `Signed out of ${count} ${count === 1 ? "session" : "sessions"}.`,
      )
      onSignedOut()
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Could not sign out all sessions."
      toast.error(message)
    }
  }

  const sessions = sessionsQuery.data ?? []
  const hasOtherSessions = sessions.some((s) => !s.isCurrent)

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <CardTitle>Active devices &amp; sessions</CardTitle>
          <CardDescription>
            Every signed-in browser or client. Revoking a device immediately blocks its
            access and refresh tokens.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void sessionsQuery.refetch()}
            disabled={sessionsQuery.isFetching}
          >
            <RefreshCwIcon data-icon="inline-start" />
            Refresh
          </Button>

          {hasOtherSessions && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleRevokeOthers()}
              disabled={revokeOthersMutation.isPending}
            >
              {revokeOthersMutation.isPending && <Spinner data-icon="inline-start" />}
              Sign out other devices
            </Button>
          )}

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="destructive"
                size="sm"
                disabled={logoutAllMutation.isPending}
              >
                <ShieldAlertIcon data-icon="inline-start" />
                Sign out all
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Sign out of all devices?</AlertDialogTitle>
                <AlertDialogDescription>
                  This revokes every active session and refresh token on your GoNaBase
                  account, including this browser.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void handleSignOutAll()}>
                  Sign out all
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {sessionsQuery.isLoading ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : sessions.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MonitorIcon />
              </EmptyMedia>
              <EmptyTitle>No active sessions</EmptyTitle>
              <EmptyDescription>
                Active sessions across browsers and API clients appear here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          sessions.map((session) => (
            <div
              key={session.id}
              className="flex flex-col justify-between gap-3 rounded-lg border p-4 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <DeviceIcon deviceType={session.deviceType} />
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {session.deviceName || session.userAgent || "Unknown client"}
                    </span>
                    {session.isCurrent && <Badge variant="secondary">Current</Badge>}
                    <Badge variant="outline">
                      {formatAuthMethod(session.authMethod)}
                    </Badge>
                    {session.isTrustedDevice && (
                      <Badge variant="secondary">
                        <ShieldCheckIcon data-icon="inline-start" />
                        Trusted
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>IP: {session.ipAddress || "Unknown"}</span>
                    <span>Last active: {formatDateTime(session.lastUsedAt)}</span>
                    <span>Expires: {formatDateTime(session.expiresAt)}</span>
                  </div>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  void handleTerminateSession(session.id, session.isCurrent)
                }
                disabled={revokingId === session.id}
              >
                {revokingId === session.id ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Trash2Icon data-icon="inline-start" />
                )}
                {revokingId === session.id ? "Revoking..." : "Revoke"}
              </Button>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}
