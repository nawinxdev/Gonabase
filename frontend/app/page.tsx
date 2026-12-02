"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  CheckCircle2Icon,
  DatabaseIcon,
  LogOutIcon,
  MonitorIcon,
  RefreshCwIcon,
  ShieldAlertIcon,
  Trash2Icon,
} from "lucide-react"
import { ProtectedRoute } from "@/components/auth/route-guards"
import { ThemeToggle } from "@/components/auth/theme-toggle"
import { useAuth } from "@/context/auth-context"
import {
  useLogoutAllMutation,
  useLogoutMutation,
  useRotateTokenMutation,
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

function getInitials(name: string | null, email: string): string {
  if (name && name.trim().length > 0) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("")
  }
  return email.slice(0, 2).toUpperCase()
}

function formatDate(iso: string | null): string {
  if (!iso) return "—"
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso))
}

function DashboardContent() {
  const { user, sessionId, isAuthenticated } = useAuth()
  const router = useRouter()

  const sessionsQuery = useSessionsQuery(isAuthenticated)
  const logoutMutation = useLogoutMutation()
  const logoutAllMutation = useLogoutAllMutation()
  const terminateMutation = useTerminateSessionMutation()
  const rotateMutation = useRotateTokenMutation()

  const [revokingId, setRevokingId] = React.useState<string | null>(null)

  async function handleSignOut() {
    try {
      await logoutMutation.mutateAsync()
      toast.success("Signed out.")
      router.replace("/login")
    } catch {
      toast.error("Sign out encountered an error.")
    }
  }

  async function handleSignOutAll() {
    try {
      const res = await logoutAllMutation.mutateAsync()
      const count = res.data.revokedSessions
      toast.success(
        `Signed out of ${count} ${count === 1 ? "session" : "sessions"}.`,
      )
      router.replace("/login")
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Could not sign out all sessions."
      toast.error(message)
    }
  }

  async function handleTerminateSession(targetId: string, isCurrent: boolean) {
    setRevokingId(targetId)
    try {
      await terminateMutation.mutateAsync(targetId)
      if (isCurrent) {
        toast.success("Current session terminated.")
        await logoutMutation.mutateAsync()
        router.replace("/login")
        return
      }
      toast.success("Session revoked.")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not revoke session."
      toast.error(message)
    } finally {
      setRevokingId(null)
    }
  }

  async function handleRotateToken() {
    try {
      await rotateMutation.mutateAsync()
      toast.success("Access and refresh tokens rotated.")
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not rotate tokens."
      toast.error(message)
      await logoutMutation.mutateAsync()
      router.replace("/login")
    }
  }

  if (!user) return null

  const sessions = sessionsQuery.data ?? []

  return (
    <div className="min-h-svh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <DatabaseIcon className="size-4" aria-hidden="true" />
            </span>
            <span className="text-base font-semibold tracking-tight">GoNaBase</span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2.5 sm:flex">
              <Avatar className="size-8">
                <AvatarFallback className="bg-accent text-xs font-medium text-accent-foreground">
                  {getInitials(user.name, user.email)}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col">
                <span className="max-w-44 truncate text-sm font-medium leading-none">
                  {user.name || user.email}
                </span>
                <span className="max-w-44 truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
              </div>
            </div>

            <ThemeToggle />

            <Button
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              disabled={logoutMutation.isPending}
            >
              {logoutMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <LogOutIcon data-icon="inline-start" />
              )}
              {logoutMutation.isPending ? "Signing out..." : "Sign out"}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Account & Security</h1>
          <p className="text-sm text-muted-foreground">
            Inspect your verified identity and manage active GoNaBase sessions.
          </p>
        </div>

        <Tabs defaultValue="account" className="flex flex-col gap-5">
          <TabsList className="w-fit">
            <TabsTrigger value="account">Account</TabsTrigger>
            <TabsTrigger value="sessions">
              Sessions ({sessionsQuery.isLoading ? "…" : sessions.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="account" className="flex flex-col gap-5">
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <CardTitle>Profile</CardTitle>
                  <CardDescription>
                    Authenticated via Bearer access token and HttpOnly refresh cookie.
                  </CardDescription>
                </div>
                <Badge variant={user.emailVerified ? "secondary" : "destructive"}>
                  <CheckCircle2Icon data-icon="inline-start" />
                  {user.emailVerified ? "Verified" : "Unverified"}
                </Badge>
              </CardHeader>

              <CardContent className="flex flex-col gap-4">
                <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">Name</dt>
                    <dd className="font-medium">{user.name || "Not set"}</dd>
                  </div>
                  <div className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">Email</dt>
                    <dd className="font-medium">{user.email}</dd>
                  </div>
                  <div className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">User ID</dt>
                    <dd className="truncate font-mono text-xs">{user.id}</dd>
                  </div>
                  <div className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">Current Session ID</dt>
                    <dd className="truncate font-mono text-xs">{sessionId || "—"}</dd>
                  </div>
                  <div className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">Verified at</dt>
                    <dd>{formatDate(user.emailVerifiedAt)}</dd>
                  </div>
                  <div className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">Member since</dt>
                    <dd>{formatDate(user.createdAt)}</dd>
                  </div>
                </dl>
              </CardContent>

              <Separator />

              <CardFooter className="flex flex-wrap items-center justify-between gap-3 pt-4">
                <span className="text-xs text-muted-foreground">
                  Test live refresh-token rotation against the Express API.
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRotateToken}
                  disabled={rotateMutation.isPending}
                >
                  {rotateMutation.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <RefreshCwIcon data-icon="inline-start" />
                  )}
                  {rotateMutation.isPending ? "Rotating..." : "Rotate session token"}
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>

          <TabsContent value="sessions" className="flex flex-col gap-5">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <CardTitle>Active sessions</CardTitle>
                  <CardDescription>
                    Revoking a session immediately invalidates its access and refresh
                    tokens.
                  </CardDescription>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void sessionsQuery.refetch()}
                    disabled={sessionsQuery.isFetching}
                  >
                    <RefreshCwIcon data-icon="inline-start" />
                    Refresh
                  </Button>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={logoutAllMutation.isPending}
                      >
                        <ShieldAlertIcon data-icon="inline-start" />
                        Sign out all devices
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Sign out of all devices?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This revokes every active session and refresh token on your
                          GoNaBase account, including this browser.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleSignOutAll}>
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
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No active sessions found.
                  </p>
                ) : (
                  sessions.map((session) => (
                    <div
                      key={session.id}
                      className="flex flex-col justify-between gap-3 rounded-lg border p-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                          <MonitorIcon className="size-4" aria-hidden="true" />
                        </span>
                        <div className="flex min-w-0 flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-medium">
                              {session.userAgent || "Unknown client"}
                            </span>
                            {session.isCurrent && (
                              <Badge variant="secondary">Current</Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span>IP: {session.ipAddress || "Unknown"}</span>
                            <span>Last active: {formatDate(session.lastUsedAt)}</span>
                            <span>Expires: {formatDate(session.expiresAt)}</span>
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
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}

export default function HomePage() {
  return (
    <ProtectedRoute>
      <DashboardContent />
    </ProtectedRoute>
  )
}
