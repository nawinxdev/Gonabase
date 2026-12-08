"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { REGEXP_ONLY_DIGITS } from "input-otp"
import { toast } from "sonner"
import { ArrowLeftIcon } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { MfaChallengeCard } from "@/components/auth/mfa-challenge-card"
import { OAuthButtons } from "@/components/auth/oauth-buttons"
import { PasswordInput } from "@/components/auth/password-input"
import { PublicOnlyRoute } from "@/components/auth/route-guards"
import {
  useLoginMutation,
  useRequestMagicLinkMutation,
  useRequestOtpMutation,
  useResendVerificationMutation,
  useVerifyOtpMutation,
} from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import {
  loginSchema,
  magicLinkRequestSchema,
  otpRequestSchema,
  type LoginFormValues,
  type MagicLinkRequestFormValues,
  type OtpRequestFormValues,
} from "@/schemas/auth.schemas"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

type AuthMode = "password" | "otp" | "magic_link"

export default function LoginPage() {
  const router = useRouter()
  const loginMutation = useLoginMutation()
  const resendMutation = useResendVerificationMutation()
  const requestOtpMutation = useRequestOtpMutation()
  const verifyOtpMutation = useVerifyOtpMutation()
  const requestMagicLinkMutation = useRequestMagicLinkMutation()

  const [authMode, setAuthMode] = React.useState<AuthMode>("password")
  const [mfaChallengeToken, setMfaChallengeToken] = React.useState<string | null>(null)

  const [otpEmailSentTo, setOtpEmailSentTo] = React.useState<string | null>(null)
  const [otpCode, setOtpCode] = React.useState("")
  const [magicLinkSentTo, setMagicLinkSentTo] = React.useState<string | null>(null)

  const passwordForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  })

  const otpEmailForm = useForm<OtpRequestFormValues>({
    resolver: zodResolver(otpRequestSchema),
    defaultValues: { email: "" },
  })

  const magicLinkForm = useForm<MagicLinkRequestFormValues>({
    resolver: zodResolver(magicLinkRequestSchema),
    defaultValues: { email: "" },
  })

  function switchAuthMode(next: string) {
    setAuthMode(next as AuthMode)
    setOtpEmailSentTo(null)
    setOtpCode("")
    setMagicLinkSentTo(null)
  }

  async function onPasswordSubmit(values: LoginFormValues) {
    try {
      const res = await loginMutation.mutateAsync(values)
      if (res.data.mfaRequired) {
        setMfaChallengeToken(res.data.challengeToken)
        return
      }
      toast.success("Signed in to GoNaBase.")
      router.replace("/dashboard")
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === "EMAIL_NOT_FOUND") {
          toast.error("Email ID does not exist")
          router.push(`/register?email=${encodeURIComponent(values.email)}`)
        } else if (err.code === "EMAIL_NOT_VERIFIED") {
          toast.error("Verify your email before signing in.", {
            action: {
              label: "Resend",
              onClick: () => void handleResendVerification(values.email),
            },
          })
        } else if (err.errors.length > 0) {
          for (const fieldErr of err.errors) {
            if (fieldErr.field === "email" || fieldErr.field === "password") {
              passwordForm.setError(fieldErr.field, { message: fieldErr.message })
            }
          }
          toast.error("Check the highlighted fields.")
        } else {
          toast.error(err.message)
        }
      } else {
        toast.error("Unable to sign in right now. Try again.")
      }
    }
  }

  async function onRequestOtp(values: OtpRequestFormValues) {
    try {
      await requestOtpMutation.mutateAsync(values.email)
      setOtpEmailSentTo(values.email)
      setOtpCode("")
      toast.success("A 6-digit code has been sent to your email.")
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "EMAIL_NOT_FOUND") {
        toast.error("Email ID does not exist")
        router.push(`/register?email=${encodeURIComponent(values.email)}`)
        return
      }
      const message =
        err instanceof ApiClientError ? err.message : "Could not send verification code."
      toast.error(message)
    }
  }

  async function onVerifyOtpSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!otpEmailSentTo) return

    if (!/^\d{6}$/.test(otpCode)) {
      toast.error("Enter the 6-digit code sent to your email.")
      return
    }

    try {
      const res = await verifyOtpMutation.mutateAsync({
        email: otpEmailSentTo,
        code: otpCode,
      })
      if (res.data.mfaRequired) {
        setMfaChallengeToken(res.data.challengeToken)
        return
      }
      toast.success("Signed in with email code.")
      router.replace("/dashboard")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Invalid or expired code."
      toast.error(message)
    }
  }

  async function onRequestMagicLink(values: MagicLinkRequestFormValues) {
    try {
      await requestMagicLinkMutation.mutateAsync(values.email)
      setMagicLinkSentTo(values.email)
      toast.success("A sign-in link has been sent to your email.")
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "EMAIL_NOT_FOUND") {
        toast.error("Email ID does not exist")
        router.push(`/register?email=${encodeURIComponent(values.email)}`)
        return
      }
      const message =
        err instanceof ApiClientError ? err.message : "Could not send magic sign-in link."
      toast.error(message)
    }
  }

  async function handleResendVerification(email: string) {
    try {
      await resendMutation.mutateAsync(email)
      toast.success("Verification email sent. Check your inbox.")
      router.push(`/verify-email?email=${encodeURIComponent(email)}`)
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Could not resend verification email."
      toast.error(message)
    }
  }

  const isBusy =
    passwordForm.formState.isSubmitting ||
    loginMutation.isPending ||
    requestOtpMutation.isPending ||
    verifyOtpMutation.isPending ||
    requestMagicLinkMutation.isPending

  return (
    <PublicOnlyRoute>
      <AuthShell>
        {mfaChallengeToken ? (
          <MfaChallengeCard
            challengeToken={mfaChallengeToken}
            onVerified={() => router.replace("/dashboard")}
            onCancel={() => {
              setMfaChallengeToken(null)
            }}
          />
        ) : (
          <Card className="border-border/80 bg-card/95 shadow-lg shadow-primary/5 backdrop-blur-sm">
            <CardHeader className="space-y-1.5 pb-4">
              <CardTitle className="text-2xl font-semibold tracking-tight">
                Welcome back
              </CardTitle>
              <CardDescription>
                Sign in with Google, GitHub, or your email credentials.
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col gap-5">
              <OAuthButtons mode="signin" disabled={isBusy} />

              <Tabs
                value={authMode}
                onValueChange={switchAuthMode}
                className="flex flex-col gap-4"
              >
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="password">Password</TabsTrigger>
                  <TabsTrigger value="otp">Email OTP</TabsTrigger>
                  <TabsTrigger value="magic_link">Magic link</TabsTrigger>
                </TabsList>

                <TabsContent value="password">
                  <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} noValidate>
                    <FieldGroup>
                      <Field
                        data-invalid={
                          Boolean(passwordForm.formState.errors.email) || undefined
                        }
                      >
                        <FieldLabel htmlFor="login-email">Email</FieldLabel>
                        <Input
                          id="login-email"
                          type="email"
                          autoComplete="email"
                          placeholder="you@gonabase.com"
                          aria-invalid={
                            Boolean(passwordForm.formState.errors.email) || undefined
                          }
                          disabled={isBusy}
                          {...passwordForm.register("email")}
                        />
                        {passwordForm.formState.errors.email && (
                          <FieldError>
                            {passwordForm.formState.errors.email.message}
                          </FieldError>
                        )}
                      </Field>

                      <Field
                        data-invalid={
                          Boolean(passwordForm.formState.errors.password) || undefined
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <FieldLabel htmlFor="login-password">Password</FieldLabel>
                          <Link
                            href="/forgot-password"
                            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                          >
                            Forgot password?
                          </Link>
                        </div>
                        <PasswordInput
                          id="login-password"
                          autoComplete="current-password"
                          placeholder="Enter your password"
                          invalid={Boolean(passwordForm.formState.errors.password)}
                          disabled={isBusy}
                          {...passwordForm.register("password")}
                        />
                        {passwordForm.formState.errors.password && (
                          <FieldError>
                            {passwordForm.formState.errors.password.message}
                          </FieldError>
                        )}
                      </Field>

                      <Button type="submit" size="lg" className="w-full" disabled={isBusy}>
                        {loginMutation.isPending && <Spinner data-icon="inline-start" />}
                        {loginMutation.isPending ? "Signing in..." : "Sign in"}
                      </Button>
                    </FieldGroup>
                  </form>
                </TabsContent>

                <TabsContent value="otp">
                  {!otpEmailSentTo ? (
                    <form onSubmit={otpEmailForm.handleSubmit(onRequestOtp)} noValidate>
                      <FieldGroup>
                        <Field
                          data-invalid={
                            Boolean(otpEmailForm.formState.errors.email) || undefined
                          }
                        >
                          <FieldLabel htmlFor="otp-email">Email</FieldLabel>
                          <Input
                            id="otp-email"
                            type="email"
                            autoComplete="email"
                            placeholder="you@gonabase.com"
                            aria-invalid={
                              Boolean(otpEmailForm.formState.errors.email) || undefined
                            }
                            disabled={isBusy}
                            {...otpEmailForm.register("email")}
                          />
                          <FieldDescription>
                            We will email a 6-digit single-use sign-in code valid for 10
                            minutes.
                          </FieldDescription>
                          {otpEmailForm.formState.errors.email && (
                            <FieldError>
                              {otpEmailForm.formState.errors.email.message}
                            </FieldError>
                          )}
                        </Field>

                        <Button
                          type="submit"
                          size="lg"
                          className="w-full"
                          disabled={isBusy}
                        >
                          {requestOtpMutation.isPending && (
                            <Spinner data-icon="inline-start" />
                          )}
                          {requestOtpMutation.isPending
                            ? "Sending code..."
                            : "Send 6-digit code"}
                        </Button>
                      </FieldGroup>
                    </form>
                  ) : (
                    <form onSubmit={onVerifyOtpSubmit} noValidate>
                      <FieldGroup>
                        <Field>
                          <FieldLabel htmlFor="email-otp-code">
                            Verification code for {otpEmailSentTo}
                          </FieldLabel>
                          <div className="flex justify-center py-1">
                            <InputOTP
                              id="email-otp-code"
                              maxLength={6}
                              pattern={REGEXP_ONLY_DIGITS}
                              value={otpCode}
                              onChange={setOtpCode}
                              disabled={isBusy}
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
                            Check your inbox or backend dev logs for the 6-digit code.
                          </FieldDescription>
                        </Field>

                        <Button
                          type="submit"
                          size="lg"
                          className="w-full"
                          disabled={isBusy}
                        >
                          {verifyOtpMutation.isPending && (
                            <Spinner data-icon="inline-start" />
                          )}
                          {verifyOtpMutation.isPending ? "Verifying..." : "Verify code"}
                        </Button>

                        <div className="flex items-center justify-between gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setOtpEmailSentTo(null)
                              setOtpCode("")
                            }}
                            disabled={isBusy}
                          >
                            <ArrowLeftIcon data-icon="inline-start" />
                            Change email
                          </Button>
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onClick={() => void onRequestOtp({ email: otpEmailSentTo })}
                            disabled={isBusy}
                          >
                            Resend code
                          </Button>
                        </div>
                      </FieldGroup>
                    </form>
                  )}
                </TabsContent>

                <TabsContent value="magic_link">
                  {!magicLinkSentTo ? (
                    <form
                      onSubmit={magicLinkForm.handleSubmit(onRequestMagicLink)}
                      noValidate
                    >
                      <FieldGroup>
                        <Field
                          data-invalid={
                            Boolean(magicLinkForm.formState.errors.email) || undefined
                          }
                        >
                          <FieldLabel htmlFor="magic-email">Email</FieldLabel>
                          <Input
                            id="magic-email"
                            type="email"
                            autoComplete="email"
                            placeholder="you@gonabase.com"
                            aria-invalid={
                              Boolean(magicLinkForm.formState.errors.email) || undefined
                            }
                            disabled={isBusy}
                            {...magicLinkForm.register("email")}
                          />
                          <FieldDescription>
                            Receive a passwordless sign-in link valid for 15 minutes.
                          </FieldDescription>
                          {magicLinkForm.formState.errors.email && (
                            <FieldError>
                              {magicLinkForm.formState.errors.email.message}
                            </FieldError>
                          )}
                        </Field>

                        <Button
                          type="submit"
                          size="lg"
                          className="w-full"
                          disabled={isBusy}
                        >
                          {requestMagicLinkMutation.isPending && (
                            <Spinner data-icon="inline-start" />
                          )}
                          {requestMagicLinkMutation.isPending
                            ? "Sending link..."
                            : "Send magic link"}
                        </Button>
                      </FieldGroup>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setMagicLinkSentTo(null)}
                      >
                        <ArrowLeftIcon data-icon="inline-start" />
                        Use a different email
                      </Button>
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>

            <CardFooter className="justify-center border-t pt-4 text-sm text-muted-foreground">
              <span>
                New to GoNaBase?{" "}
                <Link
                  href="/register"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  Create an account
                </Link>
              </span>
            </CardFooter>
          </Card>
        )}
      </AuthShell>
    </PublicOnlyRoute>
  )
}
