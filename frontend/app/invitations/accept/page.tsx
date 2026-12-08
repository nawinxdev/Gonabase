"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import {
  Building2Icon,
  CheckIcon,
  LogInIcon,
  MailIcon,
  XIcon,
} from "lucide-react"
import { ApiClientError, invitationApi } from "@/lib/api"
import { useAuth } from "@/context/auth-context"
import {
  useAcceptInvitationMutation,
  useMyPendingInvitationsQuery,
  useRejectInvitationMutation,
} from "@/hooks/use-organization-queries"
import type { PublicOrganizationInvitation } from "@/types/auth"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { formatDateTime } from "@/components/dashboard/format"
import { AuthShell } from "@/components/auth/auth-shell"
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
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

function TokenInvitationCard({ token }: { token: string }) {
  const router = useRouter()
  const { isAuthenticated, user } = useAuth()
  const [preview, setPreview] = React.useState<PublicOrganizationInvitation | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const acceptMutation = useAcceptInvitationMutation()
  const rejectMutation = useRejectInvitationMutation()

  React.useEffect(() => {
    let active = true
    async function loadPreview() {
      try {
        const res = await invitationApi.previewInvitation(token)
        if (active) setPreview(res.data.invitation)
      } catch (err) {
        if (active) {
          setError(
            err instanceof ApiClientError
              ? err.message
              : "Invitation link is invalid or expired.",
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadPreview()
    return () => {
      active = false
    }
  }, [token])

  async function handleAccept() {
    try {
      const res = await acceptMutation.mutateAsync({ token })
      toast.success(`Joined ${res.data.organization.name}.`)
      router.replace("/org/settings")
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not accept invitation.",
      )
    }
  }

  async function handleReject() {
    try {
      await rejectMutation.mutateAsync({ token })
      toast.success("Invitation declined.")
      router.replace("/org/settings")
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not decline invitation.",
      )
    }
  }

  if (loading) {
    return <Skeleton className="h-52 w-full rounded-xl" />
  }

  if (error || !preview) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Invalid invitation</CardTitle>
          <CardDescription>{error ?? "This invitation cannot be found."}</CardDescription>
        </CardHeader>
        <CardFooter>
          <Button asChild variant="outline">
            <Link href="/dashboard">Return to dashboard</Link>
          </Button>
        </CardFooter>
      </Card>
    )
  }

  const emailMatches =
    user && user.email.toLowerCase() === preview.email.toLowerCase()

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Building2Icon className="size-5 text-primary" aria-hidden="true" />
          <CardTitle>Join {preview.organizationName}</CardTitle>
        </div>
        <CardDescription>
          {preview.inviterName || preview.inviterEmail || "A teammate"} invited{" "}
          <strong>{preview.email}</strong> as{" "}
          <Badge variant="secondary" className="capitalize">
            {preview.role}
          </Badge>
          .
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground space-y-1">
        <p>
          Status:{" "}
          <Badge variant="outline" className="capitalize">
            {preview.status}
          </Badge>
        </p>
        <p>Expires: {formatDateTime(preview.expiresAt)}</p>
        {isAuthenticated && !emailMatches && (
          <p className="pt-2 text-destructive">
            You are signed in as {user?.email}. Sign in with {preview.email} to respond to
            this invitation.
          </p>
        )}
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        {!isAuthenticated ? (
          <>
            <Button asChild>
              <Link href="/login">
                <LogInIcon data-icon="inline-start" aria-hidden="true" />
                Sign in to respond
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/register">Create account</Link>
            </Button>
          </>
        ) : (
          preview.status === "pending" &&
          emailMatches && (
            <>
              <Button
                onClick={() => void handleAccept()}
                disabled={acceptMutation.isPending || rejectMutation.isPending}
              >
                {acceptMutation.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <CheckIcon data-icon="inline-start" aria-hidden="true" />
                )}
                Accept invitation
              </Button>
              <Button
                variant="outline"
                onClick={() => void handleReject()}
                disabled={acceptMutation.isPending || rejectMutation.isPending}
              >
                <XIcon data-icon="inline-start" aria-hidden="true" />
                Decline
              </Button>
            </>
          )
        )}
      </CardFooter>
    </Card>
  )
}

function PendingInvitationsInbox() {
  const router = useRouter()
  const { isAuthenticated } = useAuth()
  const query = useMyPendingInvitationsQuery(isAuthenticated)
  const acceptMutation = useAcceptInvitationMutation()
  const rejectMutation = useRejectInvitationMutation()

  if (!isAuthenticated) return null
  if (query.isLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  const invitations = query.data ?? []

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MailIcon className="size-4 text-primary" aria-hidden="true" />
          Your pending invitations
        </CardTitle>
        <CardDescription>
          Invitations sent to your verified email address.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {invitations.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            You have no pending organization invitations.
          </p>
        ) : (
          <div className="space-y-3">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{inv.organizationName}</span>
                    <Badge variant="secondary" className="capitalize">
                      {inv.role}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Invited by {inv.inviterName || inv.inviterEmail || "a member"} ·
                    Expires {formatDateTime(inv.expiresAt)}
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() =>
                      void acceptMutation
                        .mutateAsync({ invitationId: inv.id })
                        .then((res) => {
                          toast.success(`Joined ${res.data.organization.name}.`)
                          router.push("/org/settings")
                        })
                        .catch((e) =>
                          toast.error(
                            e instanceof ApiClientError ? e.message : "Accept failed.",
                          ),
                        )
                    }
                    disabled={acceptMutation.isPending || rejectMutation.isPending}
                  >
                    <CheckIcon data-icon="inline-start" aria-hidden="true" />
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void rejectMutation
                        .mutateAsync({ invitationId: inv.id })
                        .then(() => toast.success("Invitation declined."))
                        .catch((e) =>
                          toast.error(
                            e instanceof ApiClientError ? e.message : "Decline failed.",
                          ),
                        )
                    }
                    disabled={acceptMutation.isPending || rejectMutation.isPending}
                  >
                    <XIcon data-icon="inline-start" aria-hidden="true" />
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function InvitationsPageInner() {
  const searchParams = useSearchParams()
  const token = searchParams.get("token")
  const { isAuthenticated, isLoading } = useAuth()

  if (!isLoading && !isAuthenticated) {
    return (
      <AuthShell>
        <div className="w-full max-w-md space-y-4">
          {token ? (
            <TokenInvitationCard token={token} />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Sign in required</CardTitle>
                <CardDescription>
                  Sign in to view your pending organization invitations.
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button asChild>
                  <Link href="/login">Sign in</Link>
                </Button>
              </CardFooter>
            </Card>
          )}
        </div>
      </AuthShell>
    )
  }

  return (
    <WorkspaceShell
      section="Organization"
      title="Invitations"
      description="Accept or decline organization invitations sent to your email."
    >
      {token && <TokenInvitationCard token={token} />}
      <PendingInvitationsInbox />
    </WorkspaceShell>
  )
}

export default function AcceptInvitationPage() {
  return (
    <React.Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <InvitationsPageInner />
    </React.Suspense>
  )
}
