"use client"

import * as React from "react"
import Image from "next/image"
import { REGEXP_ONLY_DIGITS } from "input-otp"
import { toast } from "sonner"
import {
  CheckCircle2Icon,
  CopyIcon,
  DownloadIcon,
  KeyRoundIcon,
  LaptopIcon,
  PencilIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  Trash2Icon,
} from "lucide-react"
import { formatDateTime } from "@/components/dashboard/format"
import {
  useDevicesQuery,
  useDisableMfaMutation,
  useMfaStatusQuery,
  useRegenerateRecoveryCodesMutation,
  useRenameDeviceMutation,
  useRevokeAllDevicesMutation,
  useRevokeDeviceMutation,
  useTotpSetupMutation,
  useTotpVerifySetupMutation,
} from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import type { PublicTrustedDevice, PublicUser, TotpSetupData } from "@/types/auth"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import { PasswordInput } from "@/components/auth/password-input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

interface SecurityMfaTabProps {
  user: PublicUser
  enabled: boolean
}

export function SecurityMfaTab({ user, enabled }: SecurityMfaTabProps) {
  const mfaStatusQuery = useMfaStatusQuery(enabled)
  const devicesQuery = useDevicesQuery(enabled)
  const setupTotpMutation = useTotpSetupMutation()
  const verifySetupMutation = useTotpVerifySetupMutation()
  const disableMfaMutation = useDisableMfaMutation()
  const regenerateCodesMutation = useRegenerateRecoveryCodesMutation()
  const renameDeviceMutation = useRenameDeviceMutation()
  const revokeDeviceMutation = useRevokeDeviceMutation()
  const revokeAllDevicesMutation = useRevokeAllDevicesMutation()

  const [setupData, setSetupData] = React.useState<TotpSetupData | null>(null)
  const [setupCode, setSetupCode] = React.useState("")
  const [setupOpen, setSetupOpen] = React.useState(false)

  const [recoveryCodes, setRecoveryCodes] = React.useState<string[] | null>(null)
  const [recoveryOpen, setRecoveryOpen] = React.useState(false)

  const [reauthMode, setReauthMode] = React.useState<"disable" | "regenerate" | null>(
    null,
  )
  const [reauthPassword, setReauthPassword] = React.useState("")
  const [reauthCode, setReauthCode] = React.useState("")

  const [renamingDevice, setRenamingDevice] = React.useState<PublicTrustedDevice | null>(
    null,
  )
  const [deviceNameInput, setDeviceNameInput] = React.useState("")
  const [revokingDeviceId, setRevokingDeviceId] = React.useState<string | null>(null)

  async function handleStartSetup() {
    try {
      const res = await setupTotpMutation.mutateAsync()
      setSetupData(res.data)
      setSetupCode("")
      setSetupOpen(true)
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not start MFA setup."
      toast.error(message)
    }
  }

  async function handleVerifySetup(e: React.FormEvent) {
    e.preventDefault()
    if (!/^\d{6}$/.test(setupCode)) {
      toast.error("Enter the 6-digit code from your authenticator app.")
      return
    }
    try {
      const res = await verifySetupMutation.mutateAsync(setupCode)
      setSetupOpen(false)
      setSetupData(null)
      setRecoveryCodes(res.data.recoveryCodes)
      setRecoveryOpen(true)
      toast.success("Two-factor authentication enabled.")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Invalid authenticator code."
      toast.error(message)
    }
  }

  async function handleReauthSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!reauthMode) return

    const payload = {
      password: reauthPassword.trim() || undefined,
      code: reauthCode.trim() || undefined,
    }
    if (!payload.password && !payload.code) {
      toast.error("Enter your password or current 6-digit authenticator code.")
      return
    }

    try {
      if (reauthMode === "disable") {
        await disableMfaMutation.mutateAsync(payload)
        toast.success("Two-factor authentication disabled.")
        setReauthMode(null)
      } else {
        const res = await regenerateCodesMutation.mutateAsync(payload)
        setReauthMode(null)
        setRecoveryCodes(res.data.recoveryCodes)
        setRecoveryOpen(true)
        toast.success("Generated new backup recovery codes.")
      }
      setReauthPassword("")
      setReauthCode("")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Re-authentication failed."
      toast.error(message)
    }
  }

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${label} copied to clipboard.`)
    } catch {
      toast.error("Clipboard copy blocked by browser.")
    }
  }

  function handleDownloadRecoveryCodes() {
    if (!recoveryCodes) return
    const content = [
      "GoNaBase Backup Recovery Codes",
      `Account: ${user.email}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      ...recoveryCodes,
      "",
      "Each code can only be used once. Store them securely.",
    ].join("\n")

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = "gonabase-recovery-codes.txt"
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function handleRenameDevice(e: React.FormEvent) {
    e.preventDefault()
    if (!renamingDevice || !deviceNameInput.trim()) return

    try {
      await renameDeviceMutation.mutateAsync({
        deviceId: renamingDevice.id,
        deviceName: deviceNameInput.trim(),
      })
      toast.success("Device renamed.")
      setRenamingDevice(null)
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not rename device."
      toast.error(message)
    }
  }

  async function handleRevokeDevice(deviceId: string) {
    setRevokingDeviceId(deviceId)
    try {
      await revokeDeviceMutation.mutateAsync(deviceId)
      toast.success("Trusted device forgotten.")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not forget device."
      toast.error(message)
    } finally {
      setRevokingDeviceId(null)
    }
  }

  async function handleRevokeAllDevices() {
    try {
      const res = await revokeAllDevicesMutation.mutateAsync()
      toast.success(
        `Forgot ${res.data.revokedDevices} trusted ${res.data.revokedDevices === 1 ? "device" : "devices"}.`,
      )
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not forget devices."
      toast.error(message)
    }
  }

  const mfaStatus = mfaStatusQuery.data
  const devices = devicesQuery.data ?? []

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle>Authenticator app (TOTP)</CardTitle>
            <CardDescription>
              Protect Password, OAuth, Email OTP, and Magic Link logins with a 6-digit
              authenticator code.
            </CardDescription>
          </div>
          {mfaStatusQuery.isLoading ? (
            <Skeleton className="h-6 w-20" />
          ) : (
            <Badge variant={mfaStatus?.mfaEnabled ? "secondary" : "outline"}>
              {mfaStatus?.mfaEnabled ? (
                <ShieldCheckIcon data-icon="inline-start" />
              ) : (
                <ShieldAlertIcon data-icon="inline-start" />
              )}
              {mfaStatus?.mfaEnabled ? "Enabled" : "Not enabled"}
            </Badge>
          )}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {mfaStatus?.mfaEnabled ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4">
              <div className="flex flex-col gap-1 text-sm">
                <span className="font-medium">
                  Two-factor authentication is active
                </span>
                <span className="text-xs text-muted-foreground">
                  Enabled {formatDateTime(mfaStatus.mfaEnabledAt)} ·{" "}
                  {mfaStatus.recoveryCodesRemaining} backup recovery{" "}
                  {mfaStatus.recoveryCodesRemaining === 1 ? "code" : "codes"} remaining
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setReauthMode("regenerate")}
                >
                  <KeyRoundIcon data-icon="inline-start" />
                  Regenerate recovery codes
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setReauthMode("disable")}
                >
                  Disable MFA
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4">
              <div className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Add an authenticator app</span>
                <span className="text-xs text-muted-foreground">
                  Works with Google Authenticator, 1Password, Authy, and Apple
                  Passwords.
                </span>
              </div>
              <Button
                size="sm"
                onClick={() => void handleStartSetup()}
                disabled={setupTotpMutation.isPending}
              >
                {setupTotpMutation.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <ShieldCheckIcon data-icon="inline-start" />
                )}
                {setupTotpMutation.isPending ? "Preparing..." : "Enable TOTP MFA"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle>Remembered devices (30 days)</CardTitle>
            <CardDescription>
              Trusted browsers bypass MFA prompts for 30 days until forgotten or expired.
            </CardDescription>
          </div>

          {devices.length > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={revokeAllDevicesMutation.isPending}
                >
                  <Trash2Icon data-icon="inline-start" />
                  Forget all devices
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Forget all trusted devices?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Every remembered browser will be prompted for two-factor verification
                    on its next sign-in.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void handleRevokeAllDevices()}>
                    Forget all
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {devicesQuery.isLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : devices.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LaptopIcon />
                </EmptyMedia>
                <EmptyTitle>No remembered devices</EmptyTitle>
                <EmptyDescription>
                  Select &ldquo;Remember this device for 30 days&rdquo; during MFA
                  verification to add a trusted device.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            devices.map((device) => (
              <div
                key={device.id}
                className="flex flex-col justify-between gap-3 rounded-lg border p-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    {device.deviceType === "mobile" ? (
                      <SmartphoneIcon className="size-4" aria-hidden="true" />
                    ) : (
                      <LaptopIcon className="size-4" aria-hidden="true" />
                    )}
                  </span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {device.deviceName}
                      </span>
                      {device.isCurrent && (
                        <Badge variant="secondary">This browser</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>IP: {device.ipAddress || "Unknown"}</span>
                      <span>Last used: {formatDateTime(device.lastUsedAt)}</span>
                      <span>Expires: {formatDateTime(device.expiresAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setRenamingDevice(device)
                      setDeviceNameInput(device.deviceName)
                    }}
                  >
                    <PencilIcon data-icon="inline-start" />
                    Rename
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={revokingDeviceId === device.id}
                    onClick={() => void handleRevokeDevice(device.id)}
                  >
                    {revokingDeviceId === device.id ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Trash2Icon data-icon="inline-start" />
                    )}
                    Forget
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* TOTP Enrollment Dialog */}
      <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set up authenticator app</DialogTitle>
            <DialogDescription>
              Scan the QR code with your authenticator app, then enter the 6-digit code
              to activate MFA.
            </DialogDescription>
          </DialogHeader>

          {setupData && (
            <form onSubmit={handleVerifySetup} className="flex flex-col gap-4">
              <div className="flex flex-col items-center gap-3 rounded-lg border bg-card p-4">
                <Image
                  src={setupData.qrCodeDataUrl}
                  alt="Scan this QR code in your TOTP authenticator app"
                  width={176}
                  height={176}
                  unoptimized
                  className="size-44 rounded-md bg-white p-2"
                />
                <div className="flex w-full items-center justify-between gap-2 rounded-md bg-muted px-3 py-2">
                  <code className="truncate font-mono text-xs">
                    {setupData.manualSecret}
                  </code>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void handleCopy(setupData.manualSecret, "Authenticator secret")
                    }
                  >
                    <CopyIcon data-icon="inline-start" />
                    Copy
                  </Button>
                </div>
              </div>

              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="totp-setup-code">Verification code</FieldLabel>
                  <div className="flex justify-center py-1">
                    <InputOTP
                      id="totp-setup-code"
                      maxLength={6}
                      pattern={REGEXP_ONLY_DIGITS}
                      value={setupCode}
                      onChange={setSetupCode}
                      disabled={verifySetupMutation.isPending}
                      autoFocus
                    >
                      <InputOTPGroup>
                        <InputOTPSlot index={0} />
                        <InputOTPSlot index={1} />
                        <InputOTPSlot index={2} />
                      </InputOTPGroup>
                      <InputOTPSeparator />
                      <InputOTPGroup>
                        <InputOTPSlot index={3} />
                        <InputOTPSlot index={4} />
                        <InputOTPSlot index={5} />
                      </InputOTPGroup>
                    </InputOTP>
                  </div>
                </Field>
              </FieldGroup>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSetupOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={verifySetupMutation.isPending}>
                  {verifySetupMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  {verifySetupMutation.isPending ? "Verifying..." : "Verify & enable"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Backup Recovery Codes Dialog */}
      <Dialog open={recoveryOpen} onOpenChange={setRecoveryOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Save your backup recovery codes</DialogTitle>
            <DialogDescription>
              Store these 10 single-use codes in a safe place. They will not be shown
              again.
            </DialogDescription>
          </DialogHeader>

          {recoveryCodes && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/50 p-4 font-mono text-sm">
                {recoveryCodes.map((code) => (
                  <div
                    key={code}
                    className="flex items-center gap-2 rounded bg-background px-2.5 py-1.5"
                  >
                    <CheckCircle2Icon
                      className="size-3.5 text-primary"
                      aria-hidden="true"
                    />
                    <span>{code}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void handleCopy(recoveryCodes.join("\n"), "Recovery codes")
                  }
                >
                  <CopyIcon data-icon="inline-start" />
                  Copy all
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadRecoveryCodes}
                >
                  <DownloadIcon data-icon="inline-start" />
                  Download .txt
                </Button>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" onClick={() => setRecoveryOpen(false)}>
              I saved these codes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Re-authentication Dialog for Disable MFA / Regenerate Codes */}
      <Dialog
        open={Boolean(reauthMode)}
        onOpenChange={(open) => {
          if (!open) setReauthMode(null)
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {reauthMode === "disable"
                ? "Disable two-factor authentication"
                : "Regenerate backup recovery codes"}
            </DialogTitle>
            <DialogDescription>
              Confirm your identity with your{" "}
              {user.hasPassword ? "password or " : ""}6-digit authenticator code.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleReauthSubmit}>
            <FieldGroup>
              {user.hasPassword && (
                <Field>
                  <FieldLabel htmlFor="reauth-password">Password</FieldLabel>
                  <PasswordInput
                    id="reauth-password"
                    placeholder="Enter account password"
                    value={reauthPassword}
                    onChange={(e) => setReauthPassword(e.target.value)}
                  />
                </Field>
              )}

              <Field>
                <FieldLabel htmlFor="reauth-totp">
                  {user.hasPassword ? "Or authenticator code" : "Authenticator code"}
                </FieldLabel>
                <Input
                  id="reauth-totp"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  className="font-mono"
                  value={reauthCode}
                  onChange={(e) => setReauthCode(e.target.value)}
                />
                <FieldDescription>
                  {reauthMode === "disable"
                    ? "Disabling MFA also removes all remembered trusted devices."
                    : "Existing unused recovery codes will be invalidated."}
                </FieldDescription>
              </Field>

              <DialogFooter className="mt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReauthMode(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant={reauthMode === "disable" ? "destructive" : "default"}
                  disabled={
                    disableMfaMutation.isPending || regenerateCodesMutation.isPending
                  }
                >
                  {(disableMfaMutation.isPending ||
                    regenerateCodesMutation.isPending) && (
                    <Spinner data-icon="inline-start" />
                  )}
                  Confirm
                </Button>
              </DialogFooter>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rename Trusted Device Dialog */}
      <Dialog
        open={Boolean(renamingDevice)}
        onOpenChange={(open) => {
          if (!open) setRenamingDevice(null)
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename trusted device</DialogTitle>
            <DialogDescription>
              Give this remembered browser a recognizable label.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenameDevice}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="rename-device-input">Device name</FieldLabel>
                <Input
                  id="rename-device-input"
                  maxLength={80}
                  value={deviceNameInput}
                  onChange={(e) => setDeviceNameInput(e.target.value)}
                  autoFocus
                />
              </Field>
              <DialogFooter className="mt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRenamingDevice(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={renameDeviceMutation.isPending}>
                  {renameDeviceMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  Save name
                </Button>
              </DialogFooter>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
