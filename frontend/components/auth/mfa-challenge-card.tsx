"use client"

import * as React from "react"
import { REGEXP_ONLY_DIGITS } from "input-otp"
import { toast } from "sonner"
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  KeyRoundIcon,
  ShieldCheckIcon,
} from "lucide-react"
import { useVerifyMfaMutation } from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import type { MfaMethod } from "@/types/auth"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import { Spinner } from "@/components/ui/spinner"

interface MfaChallengeCardProps {
  challengeToken: string
  onVerified: () => void
  onCancel: () => void
}

export function MfaChallengeCard({
  challengeToken,
  onVerified,
  onCancel,
}: MfaChallengeCardProps) {
  const verifyMfaMutation = useVerifyMfaMutation()
  const [method, setMethod] = React.useState<MfaMethod>("totp")
  const [code, setCode] = React.useState("")
  const [rememberDevice, setRememberDevice] = React.useState(false)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)

  function handleMethodSwitch(nextMethod: MfaMethod) {
    setMethod(nextMethod)
    setCode("")
    setErrorMsg(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)

    const trimmed = code.trim()
    if (method === "totp" && !/^\d{6}$/.test(trimmed)) {
      setErrorMsg("Enter the 6-digit code from your authenticator app.")
      return
    }
    if (method === "recovery_code" && trimmed.replace(/[^A-Za-z0-9]/g, "").length < 6) {
      setErrorMsg("Enter a valid backup recovery code (e.g. ABCD-EF23).")
      return
    }

    try {
      await verifyMfaMutation.mutateAsync({
        challengeToken,
        method,
        code: trimmed,
        rememberDevice,
      })
      toast.success("Signed in to GoNaBase.")
      onVerified()
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Verification failed. Try again."
      setErrorMsg(message)
      toast.error(message)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2 text-primary">
          <ShieldCheckIcon className="size-5" aria-hidden="true" />
          <CardTitle className="text-xl">Two-factor verification</CardTitle>
        </div>
        <CardDescription>
          {method === "totp"
            ? "Enter the 6-digit code from your authenticator app."
            : "Enter one of your single-use backup recovery codes."}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {errorMsg && (
          <Alert variant="destructive">
            <AlertCircleIcon aria-hidden="true" />
            <AlertTitle>Verification failed</AlertTitle>
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <FieldGroup>
            {method === "totp" ? (
              <Field data-invalid={Boolean(errorMsg) || undefined}>
                <FieldLabel htmlFor="mfa-totp-code">Authenticator code</FieldLabel>
                <div className="flex justify-center py-1">
                  <InputOTP
                    id="mfa-totp-code"
                    maxLength={6}
                    pattern={REGEXP_ONLY_DIGITS}
                    value={code}
                    onChange={setCode}
                    disabled={verifyMfaMutation.isPending}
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
                <FieldDescription>
                  Codes refresh every 30 seconds. Paste is supported.
                </FieldDescription>
              </Field>
            ) : (
              <Field data-invalid={Boolean(errorMsg) || undefined}>
                <FieldLabel htmlFor="mfa-recovery-code">Backup recovery code</FieldLabel>
                <Input
                  id="mfa-recovery-code"
                  type="text"
                  autoComplete="one-time-code"
                  placeholder="ABCD-EF23"
                  className="font-mono uppercase"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  aria-invalid={Boolean(errorMsg) || undefined}
                  disabled={verifyMfaMutation.isPending}
                  autoFocus
                />
                <FieldDescription>
                  Each recovery code can be used only once.
                </FieldDescription>
                {errorMsg && <FieldError>{errorMsg}</FieldError>}
              </Field>
            )}

            <Field orientation="horizontal">
              <Checkbox
                id="remember-device"
                checked={rememberDevice}
                onCheckedChange={(checked) => setRememberDevice(checked === true)}
                disabled={verifyMfaMutation.isPending}
              />
              <FieldLabel htmlFor="remember-device" className="font-normal">
                Remember this device for 30 days
              </FieldLabel>
            </Field>

            <Button
              type="submit"
              className="w-full"
              disabled={verifyMfaMutation.isPending}
            >
              {verifyMfaMutation.isPending && <Spinner data-icon="inline-start" />}
              {verifyMfaMutation.isPending ? "Verifying..." : "Verify and sign in"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onCancel}
          disabled={verifyMfaMutation.isPending}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          Back
        </Button>

        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={() =>
            handleMethodSwitch(method === "totp" ? "recovery_code" : "totp")
          }
          disabled={verifyMfaMutation.isPending}
        >
          <KeyRoundIcon data-icon="inline-start" />
          {method === "totp" ? "Use backup recovery code" : "Use authenticator app"}
        </Button>
      </CardFooter>
    </Card>
  )
}
