"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import {
  CheckCircle2Icon,
  KeyRoundIcon,
  Link2Icon,
  RefreshCwIcon,
  UnlinkIcon,
} from "lucide-react"
import { GitHubMark, GoogleMark } from "@/components/auth/oauth-buttons"
import { PasswordInput } from "@/components/auth/password-input"
import { formatDateTime } from "@/components/dashboard/format"
import {
  useProvidersQuery,
  useRotateTokenMutation,
  useStartOAuthLinkMutation,
  useUnlinkOAuthMutation,
  useUpdatePasswordMutation,
} from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import {
  updatePasswordSchema,
  type UpdatePasswordFormValues,
} from "@/schemas/auth.schemas"
import type { OAuthProvider, PublicUser } from "@/types/auth"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"

interface AccountTabProps {
  user: PublicUser
  sessionId: string | null
  onSessionInvalidated: () => Promise<void>
}

export function AccountTab({
  user,
  sessionId,
  onSessionInvalidated,
}: AccountTabProps) {
  const providersQuery = useProvidersQuery()
  const rotateMutation = useRotateTokenMutation()
  const startLinkMutation = useStartOAuthLinkMutation()
  const unlinkMutation = useUnlinkOAuthMutation()
  const updatePasswordMutation = useUpdatePasswordMutation()

  const [passwordDialogOpen, setPasswordDialogOpen] = React.useState(false)
  const [busyProvider, setBusyProvider] = React.useState<OAuthProvider | null>(null)

  const passwordForm = useForm<UpdatePasswordFormValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  })

  async function handleRotateToken() {
    try {
      await rotateMutation.mutateAsync()
      toast.success("Access and refresh tokens rotated.")
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not rotate tokens."
      toast.error(message)
      await onSessionInvalidated()
    }
  }

  async function handleLinkProvider(provider: OAuthProvider) {
    setBusyProvider(provider)
    try {
      const res = await startLinkMutation.mutateAsync(provider)
      window.location.assign(res.data.authorizationUrl)
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : `Could not connect ${provider}.`
      toast.error(message)
      setBusyProvider(null)
    }
  }

  async function handleUnlinkProvider(provider: OAuthProvider) {
    setBusyProvider(provider)
    try {
      await unlinkMutation.mutateAsync(provider)
      toast.success(`Disconnected ${provider}.`)
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : `Could not disconnect ${provider}.`
      toast.error(message)
    } finally {
      setBusyProvider(null)
    }
  }

  async function onSubmitPassword(values: UpdatePasswordFormValues) {
    try {
      await updatePasswordMutation.mutateAsync({
        currentPassword: user.hasPassword ? values.currentPassword : undefined,
        newPassword: values.newPassword,
      })
      toast.success(user.hasPassword ? "Password updated." : "Password added.")
      passwordForm.reset()
      setPasswordDialogOpen(false)
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not update password."
      toast.error(message)
    }
  }

  const configuredProviders = providersQuery.data
  const providersList: Array<{
    id: OAuthProvider
    label: string
    configured: boolean
    icon: React.ReactNode
  }> = [
    {
      id: "google",
      label: "Google",
      configured: Boolean(configuredProviders?.google),
      icon: <GoogleMark className="size-4" />,
    },
    {
      id: "github",
      label: "GitHub",
      configured: Boolean(configuredProviders?.github),
      icon: <GitHubMark className="size-4" />,
    },
  ]

  return (
    <div className="flex flex-col gap-5">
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
              <dd>{formatDateTime(user.emailVerifiedAt)}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">Member since</dt>
              <dd>{formatDateTime(user.createdAt)}</dd>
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
            onClick={() => void handleRotateToken()}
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

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle>Sign-in methods</CardTitle>
            <CardDescription>
              Manage password credentials and linked OAuth providers.
            </CardDescription>
          </div>

          <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <KeyRoundIcon data-icon="inline-start" />
                {user.hasPassword ? "Change password" : "Set a password"}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {user.hasPassword ? "Change password" : "Set account password"}
                </DialogTitle>
                <DialogDescription>
                  {user.hasPassword
                    ? "Changing your password revokes other sessions and trusted devices."
                    : "Adding a password lets you sign in with email and password in addition to OAuth."}
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={passwordForm.handleSubmit(onSubmitPassword)} noValidate>
                <FieldGroup>
                  {user.hasPassword && (
                    <Field
                      data-invalid={
                        Boolean(passwordForm.formState.errors.currentPassword) ||
                        undefined
                      }
                    >
                      <FieldLabel htmlFor="current-password">
                        Current password
                      </FieldLabel>
                      <PasswordInput
                        id="current-password"
                        autoComplete="current-password"
                        placeholder="Enter current password"
                        invalid={Boolean(passwordForm.formState.errors.currentPassword)}
                        disabled={updatePasswordMutation.isPending}
                        {...passwordForm.register("currentPassword")}
                      />
                      {passwordForm.formState.errors.currentPassword && (
                        <FieldError>
                          {passwordForm.formState.errors.currentPassword.message}
                        </FieldError>
                      )}
                    </Field>
                  )}

                  <Field
                    data-invalid={
                      Boolean(passwordForm.formState.errors.newPassword) || undefined
                    }
                  >
                    <FieldLabel htmlFor="new-password">New password</FieldLabel>
                    <PasswordInput
                      id="new-password"
                      autoComplete="new-password"
                      placeholder="10+ chars with upper, lower, number, symbol"
                      invalid={Boolean(passwordForm.formState.errors.newPassword)}
                      disabled={updatePasswordMutation.isPending}
                      {...passwordForm.register("newPassword")}
                    />
                    {passwordForm.formState.errors.newPassword && (
                      <FieldError>
                        {passwordForm.formState.errors.newPassword.message}
                      </FieldError>
                    )}
                  </Field>

                  <Field
                    data-invalid={
                      Boolean(passwordForm.formState.errors.confirmNewPassword) ||
                      undefined
                    }
                  >
                    <FieldLabel htmlFor="confirm-new-password">
                      Confirm new password
                    </FieldLabel>
                    <PasswordInput
                      id="confirm-new-password"
                      autoComplete="new-password"
                      placeholder="Re-enter new password"
                      invalid={Boolean(
                        passwordForm.formState.errors.confirmNewPassword,
                      )}
                      disabled={updatePasswordMutation.isPending}
                      {...passwordForm.register("confirmNewPassword")}
                    />
                    {passwordForm.formState.errors.confirmNewPassword && (
                      <FieldError>
                        {passwordForm.formState.errors.confirmNewPassword.message}
                      </FieldError>
                    )}
                  </Field>

                  <DialogFooter className="mt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setPasswordDialogOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={updatePasswordMutation.isPending}>
                      {updatePasswordMutation.isPending && (
                        <Spinner data-icon="inline-start" />
                      )}
                      {updatePasswordMutation.isPending
                        ? "Saving..."
                        : user.hasPassword
                          ? "Save password"
                          : "Add password"}
                    </Button>
                  </DialogFooter>
                </FieldGroup>
              </form>
            </DialogContent>
          </Dialog>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {providersList.map((provider) => {
            const isLinked = user.linkedProviders.includes(provider.id)
            const isBusy = busyProvider === provider.id
            const canUnlink =
              isLinked &&
              (user.hasPassword || user.linkedProviders.length > 1)

            return (
              <div
                key={provider.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5"
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-md bg-muted">
                    {provider.icon}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{provider.label}</span>
                    <span className="text-xs text-muted-foreground">
                      {isLinked
                        ? "Connected for one-click OAuth sign-in"
                        : provider.configured
                          ? "Not connected"
                          : "OAuth credentials not configured on server"}
                    </span>
                  </div>
                </div>

                {isLinked ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!canUnlink || isBusy}
                    onClick={() => void handleUnlinkProvider(provider.id)}
                  >
                    {isBusy ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <UnlinkIcon data-icon="inline-start" />
                    )}
                    {canUnlink ? "Disconnect" : "Primary method"}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!provider.configured || isBusy}
                    onClick={() => void handleLinkProvider(provider.id)}
                  >
                    {isBusy ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Link2Icon data-icon="inline-start" />
                    )}
                    Connect
                  </Button>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
