"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import {
  AlertCircleIcon,
  CameraIcon,
  CheckCircle2Icon,
  KeyRoundIcon,
  Link2Icon,
  MailIcon,
  RefreshCwIcon,
  Trash2Icon,
  UnlinkIcon,
} from "lucide-react"
import { GitHubMark, GoogleMark } from "@/components/auth/oauth-buttons"
import { PasswordInput } from "@/components/auth/password-input"
import { formatDateTime } from "@/components/dashboard/format"
import {
  entriesToMetadataMap,
  MetadataEditor,
  metadataMapToEntries,
  type MetadataEntry,
} from "@/components/dashboard/metadata-editor"
import {
  useConfirmEmailChangeMutation,
  useDeleteAccountMutation,
  useProvidersQuery,
  useRemoveAvatarMutation,
  useRequestEmailChangeMutation,
  useRotateTokenMutation,
  useStartOAuthLinkMutation,
  useUnlinkOAuthMutation,
  useUpdatePasswordMutation,
  useUpdateProfileMutation,
  useUploadAvatarMutation,
} from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import {
  profileSchema,
  requestEmailChangeSchema,
  updatePasswordSchema,
  type ProfileFormValues,
  type RequestEmailChangeFormValues,
  type UpdatePasswordFormValues,
} from "@/schemas/auth.schemas"
import type { OAuthProvider, PublicUser } from "@/types/auth"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"

interface AccountTabProps {
  user: PublicUser
  sessionId: string | null
  onSessionInvalidated: () => Promise<void>
  onAccountDeleted: () => void
}

function getInitials(name: string | null, email: string): string {
  if (name && name.trim().length > 0) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("")
  }
  return email.slice(0, 2).toUpperCase()
}

export function AccountTab({
  user,
  sessionId,
  onSessionInvalidated,
  onAccountDeleted,
}: AccountTabProps) {
  const providersQuery = useProvidersQuery()
  const updateProfileMutation = useUpdateProfileMutation()
  const uploadAvatarMutation = useUploadAvatarMutation()
  const removeAvatarMutation = useRemoveAvatarMutation()
  const requestEmailMutation = useRequestEmailChangeMutation()
  const confirmEmailMutation = useConfirmEmailChangeMutation()
  const updatePasswordMutation = useUpdatePasswordMutation()
  const deleteAccountMutation = useDeleteAccountMutation()
  const rotateMutation = useRotateTokenMutation()
  const startLinkMutation = useStartOAuthLinkMutation()
  const unlinkMutation = useUnlinkOAuthMutation()

  const fileInputRef = React.useRef<HTMLInputElement | null>(null)
  const [publicMetadataEntries, setPublicMetadataEntries] = React.useState<
    MetadataEntry[]
  >(() => metadataMapToEntries(user.publicMetadata))

  const [passwordDialogOpen, setPasswordDialogOpen] = React.useState(false)
  const [emailDialogOpen, setEmailDialogOpen] = React.useState(false)
  const [emailTokenInput, setEmailTokenInput] = React.useState("")
  const [busyProvider, setBusyProvider] = React.useState<OAuthProvider | null>(null)

  const [deletePassword, setDeletePassword] = React.useState("")
  const [deleteConfirmation, setDeleteConfirmation] = React.useState("")

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    values: {
      name: user.name ?? "",
      bio: user.bio ?? "",
      phone: user.phone ?? "",
      location: user.location ?? "",
    },
  })

  const emailForm = useForm<RequestEmailChangeFormValues>({
    resolver: zodResolver(requestEmailChangeSchema),
    defaultValues: {
      newEmail: "",
      currentPassword: "",
    },
  })

  const passwordForm = useForm<UpdatePasswordFormValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  })

  async function onSaveProfile(values: ProfileFormValues) {
    try {
      await updateProfileMutation.mutateAsync({
        name: values.name.trim() || null,
        bio: values.bio.trim() || null,
        phone: values.phone.trim() || null,
        location: values.location.trim() || null,
        publicMetadata: entriesToMetadataMap(publicMetadataEntries),
      })
      toast.success("Profile updated.")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not save profile."
      toast.error(message)
    }
  }

  function handleAvatarFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Select a PNG, JPEG, or WebP image.")
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Image must be smaller than 2 MB.")
      return
    }

    const reader = new FileReader()
    reader.onload = async () => {
      const dataUrl = reader.result
      if (typeof dataUrl !== "string") return
      try {
        await uploadAvatarMutation.mutateAsync(dataUrl)
        toast.success("Profile photo updated.")
      } catch (err) {
        const message =
          err instanceof ApiClientError ? err.message : "Could not upload image."
        toast.error(message)
      }
    }
    reader.readAsDataURL(file)
  }

  async function handleRemoveAvatar() {
    try {
      await removeAvatarMutation.mutateAsync()
      toast.success("Profile photo removed.")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not remove photo."
      toast.error(message)
    }
  }

  async function onRequestEmailChange(values: RequestEmailChangeFormValues) {
    try {
      await requestEmailMutation.mutateAsync({
        newEmail: values.newEmail,
        currentPassword: user.hasPassword ? values.currentPassword : undefined,
      })
      toast.success("Verification token sent to your new email (check dev logs).")
      emailForm.reset()
      setEmailDialogOpen(false)
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not request email change."
      toast.error(message)
    }
  }

  async function handleConfirmEmailChange(e: React.FormEvent) {
    e.preventDefault()
    if (!emailTokenInput.trim()) return
    try {
      await confirmEmailMutation.mutateAsync(emailTokenInput.trim())
      setEmailTokenInput("")
      toast.success("Email address updated.")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Invalid or expired token."
      toast.error(message)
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

  async function handleDeleteAccount() {
    if (deleteConfirmation !== "DELETE") {
      toast.error('Type "DELETE" to confirm account deletion.')
      return
    }

    try {
      await deleteAccountMutation.mutateAsync({
        password: user.hasPassword ? deletePassword : undefined,
        confirmation: "DELETE",
      })
      toast.success("Account deleted permanently.")
      onAccountDeleted()
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not delete account."
      toast.error(message)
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
    <div className="flex flex-col gap-6">
      {/* Profile & Avatar Card */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle>Identity &amp; Profile</CardTitle>
            <CardDescription>
              Update your profile image, contact details, and public metadata.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={user.role === "admin" ? "default" : "outline"}>
              {user.role === "admin" ? "Admin" : "Member"}
            </Badge>
            <Badge variant={user.emailVerified ? "secondary" : "destructive"}>
              <CheckCircle2Icon data-icon="inline-start" />
              {user.emailVerified ? "Verified" : "Unverified"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          {/* Avatar Upload Row */}
          <div className="flex flex-wrap items-center gap-4">
            <Avatar className="size-16">
              {user.avatarUrl && (
                <AvatarImage
                  src={user.avatarUrl}
                  alt={user.name || user.email}
                />
              )}
              <AvatarFallback className="bg-accent text-base font-medium text-accent-foreground">
                {getInitials(user.name, user.email)}
              </AvatarFallback>
            </Avatar>

            <div className="flex flex-col gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleAvatarFileSelect}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadAvatarMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadAvatarMutation.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <CameraIcon data-icon="inline-start" />
                  )}
                  Upload photo
                </Button>
                {user.avatarUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={removeAvatarMutation.isPending}
                    onClick={() => void handleRemoveAvatar()}
                  >
                    Remove
                  </Button>
                )}
              </div>
              <span className="text-xs text-muted-foreground">
                PNG, JPEG, or WebP under 450 KB.
              </span>
            </div>
          </div>

          <Separator />

          <form
            onSubmit={profileForm.handleSubmit(onSaveProfile)}
            className="flex flex-col gap-6"
            noValidate
          >
            <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                data-invalid={Boolean(profileForm.formState.errors.name) || undefined}
              >
                <FieldLabel htmlFor="profile-name">Full name</FieldLabel>
                <Input
                  id="profile-name"
                  placeholder="Alex Rivera"
                  {...profileForm.register("name")}
                />
                {profileForm.formState.errors.name && (
                  <FieldError>{profileForm.formState.errors.name.message}</FieldError>
                )}
              </Field>

              <Field
                data-invalid={Boolean(profileForm.formState.errors.phone) || undefined}
              >
                <FieldLabel htmlFor="profile-phone">Phone</FieldLabel>
                <Input
                  id="profile-phone"
                  placeholder="+1 555 0100"
                  {...profileForm.register("phone")}
                />
                {profileForm.formState.errors.phone && (
                  <FieldError>{profileForm.formState.errors.phone.message}</FieldError>
                )}
              </Field>

              <Field
                data-invalid={
                  Boolean(profileForm.formState.errors.location) || undefined
                }
                className="sm:col-span-2"
              >
                <FieldLabel htmlFor="profile-location">Location</FieldLabel>
                <Input
                  id="profile-location"
                  placeholder="San Francisco, CA"
                  {...profileForm.register("location")}
                />
                {profileForm.formState.errors.location && (
                  <FieldError>
                    {profileForm.formState.errors.location.message}
                  </FieldError>
                )}
              </Field>

              <Field
                data-invalid={Boolean(profileForm.formState.errors.bio) || undefined}
                className="sm:col-span-2"
              >
                <FieldLabel htmlFor="profile-bio">Bio</FieldLabel>
                <Textarea
                  id="profile-bio"
                  rows={3}
                  placeholder="Tell us about yourself or your role."
                  {...profileForm.register("bio")}
                />
                {profileForm.formState.errors.bio && (
                  <FieldError>{profileForm.formState.errors.bio.message}</FieldError>
                )}
              </Field>
            </FieldGroup>

            <Separator />

            <MetadataEditor
              title="Public metadata"
              description="Client-visible custom attributes stored on your identity profile."
              badgeLabel="Public"
              entries={publicMetadataEntries}
              onChange={setPublicMetadataEntries}
              disabled={updateProfileMutation.isPending}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-muted-foreground">
                ID: <code className="font-mono">{user.id}</code> · Joined{" "}
                {formatDateTime(user.createdAt)}
              </div>
              <Button type="submit" disabled={updateProfileMutation.isPending}>
                {updateProfileMutation.isPending && <Spinner data-icon="inline-start" />}
                Save profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Email Address Card */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle>Email address</CardTitle>
            <CardDescription>
              Primary email used for sign-in, security alerts, and recovery.
            </CardDescription>
          </div>

          <Dialog open={emailDialogOpen} onOpenChange={setEmailDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <MailIcon data-icon="inline-start" />
                Change email
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Update email address</DialogTitle>
                <DialogDescription>
                  We will send a confirmation token to your new email before switching.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={emailForm.handleSubmit(onRequestEmailChange)} noValidate>
                <FieldGroup>
                  <Field
                    data-invalid={Boolean(emailForm.formState.errors.newEmail) || undefined}
                  >
                    <FieldLabel htmlFor="new-email">New email address</FieldLabel>
                    <Input
                      id="new-email"
                      type="email"
                      placeholder="new-email@gonabase.com"
                      {...emailForm.register("newEmail")}
                    />
                    {emailForm.formState.errors.newEmail && (
                      <FieldError>
                        {emailForm.formState.errors.newEmail.message}
                      </FieldError>
                    )}
                  </Field>

                  {user.hasPassword && (
                    <Field>
                      <FieldLabel htmlFor="email-change-password">
                        Current password
                      </FieldLabel>
                      <PasswordInput
                        id="email-change-password"
                        placeholder="Confirm your password"
                        {...emailForm.register("currentPassword")}
                      />
                    </Field>
                  )}

                  <DialogFooter className="mt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEmailDialogOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={requestEmailMutation.isPending}>
                      {requestEmailMutation.isPending && (
                        <Spinner data-icon="inline-start" />
                      )}
                      Send verification
                    </Button>
                  </DialogFooter>
                </FieldGroup>
              </form>
            </DialogContent>
          </Dialog>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center justify-between rounded-lg border p-3.5 text-sm">
            <span className="font-medium">{user.email}</span>
            <Badge variant="secondary">Primary</Badge>
          </div>

          {user.pendingEmail && (
            <Alert>
              <AlertCircleIcon aria-hidden="true" />
              <AlertTitle>Pending email change: {user.pendingEmail}</AlertTitle>
              <AlertDescription className="flex flex-col gap-3">
                <span>
                  Paste the verification token sent to {user.pendingEmail} (or check
                  backend dev logs) to finalize the change.
                </span>
                <form
                  onSubmit={handleConfirmEmailChange}
                  className="flex flex-wrap items-center gap-2"
                >
                  <Input
                    placeholder="Verification token"
                    className="max-w-xs font-mono text-xs"
                    value={emailTokenInput}
                    onChange={(e) => setEmailTokenInput(e.target.value)}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={confirmEmailMutation.isPending}
                  >
                    {confirmEmailMutation.isPending && (
                      <Spinner data-icon="inline-start" />
                    )}
                    Confirm email
                  </Button>
                </form>
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Sign-in Methods & Password */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle>Sign-in methods &amp; password</CardTitle>
            <CardDescription>
              Manage password credentials and linked Google/GitHub providers.
            </CardDescription>
          </div>

          <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <KeyRoundIcon data-icon="inline-start" />
                {user.hasPassword ? "Update password" : "Set a password"}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {user.hasPassword ? "Update password" : "Set account password"}
                </DialogTitle>
                <DialogDescription>
                  {user.hasPassword
                    ? "Updating your password revokes other sessions and trusted devices."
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
              isLinked && (user.hasPassword || user.linkedProviders.length > 1)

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

        <Separator />

        <CardFooter className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <span className="text-xs text-muted-foreground">
            Current Session: <code className="font-mono">{sessionId || "—"}</code>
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
            Rotate session token
          </Button>
        </CardFooter>
      </Card>

      {/* Danger Zone: Account Deletion */}
      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-destructive">Danger zone</CardTitle>
          <CardDescription>
            Permanently delete your GoNaBase account, sessions, and identity metadata.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm">
                <Trash2Icon data-icon="inline-start" />
                Delete account
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete your account permanently?</AlertDialogTitle>
                <AlertDialogDescription>
                  This action cannot be undone. All sessions, MFA settings, and metadata
                  will be erased.
                </AlertDialogDescription>
              </AlertDialogHeader>

              <FieldGroup>
                {user.hasPassword && (
                  <Field>
                    <FieldLabel htmlFor="delete-account-password">Password</FieldLabel>
                    <PasswordInput
                      id="delete-account-password"
                      placeholder="Enter your password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                    />
                  </Field>
                )}

                <Field>
                  <FieldLabel htmlFor="delete-account-confirm">
                    Type DELETE to confirm
                  </FieldLabel>
                  <Input
                    id="delete-account-confirm"
                    placeholder="DELETE"
                    className="font-mono"
                    value={deleteConfirmation}
                    onChange={(e) => setDeleteConfirmation(e.target.value)}
                  />
                  <FieldDescription>
                    Case-sensitive confirmation required.
                  </FieldDescription>
                </Field>
              </FieldGroup>

              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault()
                    void handleDeleteAccount()
                  }}
                >
                  Delete permanently
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  )
}
