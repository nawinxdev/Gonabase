"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { AlertCircleIcon, CheckCircle2Icon, MailIcon } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import {
  useResendVerificationMutation,
  useVerifyEmailMutation,
} from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import {
  resendVerificationSchema,
  verifyEmailSchema,
  type ResendVerificationFormValues,
  type VerifyEmailFormValues,
} from "@/schemas/auth.schemas"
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
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const router = useRouter()

  const initialToken = searchParams.get("token") ?? ""
  const initialEmail = searchParams.get("email") ?? ""

  const verifyMutation = useVerifyEmailMutation()
  const resendMutation = useResendVerificationMutation()

  const [verified, setVerified] = React.useState(false)
  const [formError, setFormError] = React.useState<string | null>(null)
  const autoVerifyTriggered = React.useRef(false)

  const verifyForm = useForm<VerifyEmailFormValues>({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: { token: initialToken },
  })

  const resendForm = useForm<ResendVerificationFormValues>({
    resolver: zodResolver(resendVerificationSchema),
    defaultValues: { email: initialEmail },
  })

  const submitToken = React.useCallback(
    async (rawToken: string) => {
      setFormError(null)
      try {
        await verifyMutation.mutateAsync(rawToken)
        setVerified(true)
        toast.success("Email verified. You can now sign in.")
      } catch (err) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : "Verification failed. Request a new token."
        setFormError(message)
        toast.error(message)
      }
    },
    [verifyMutation],
  )

  React.useEffect(() => {
    if (initialToken && !autoVerifyTriggered.current) {
      autoVerifyTriggered.current = true
      void submitToken(initialToken)
    }
  }, [initialToken, submitToken])

  async function onVerifySubmit(values: VerifyEmailFormValues) {
    await submitToken(values.token)
  }

  async function onResendSubmit(values: ResendVerificationFormValues) {
    try {
      await resendMutation.mutateAsync(values.email)
      toast.success(
        "If an unverified account exists for that email, a new verification link was sent.",
      )
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Could not send verification email."
      toast.error(message)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Verify your email</CardTitle>
        <CardDescription>
          {verified
            ? "Your email address is confirmed."
            : "Paste the verification token from your email or backend terminal log."}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {verified ? (
          <div className="flex flex-col gap-4">
            <Alert>
              <CheckCircle2Icon aria-hidden="true" />
              <AlertTitle>Verification complete</AlertTitle>
              <AlertDescription>
                Your GoNaBase account is active. Sign in with your email and password.
              </AlertDescription>
            </Alert>
            <Button className="w-full" onClick={() => router.push("/login")}>
              Sign in
            </Button>
          </div>
        ) : (
          <>
            {formError && (
              <Alert variant="destructive">
                <AlertCircleIcon aria-hidden="true" />
                <AlertTitle>Verification failed</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={verifyForm.handleSubmit(onVerifySubmit)} noValidate>
              <FieldGroup>
                <Field
                  data-invalid={
                    Boolean(verifyForm.formState.errors.token) || undefined
                  }
                >
                  <FieldLabel htmlFor="verify-token">Verification token</FieldLabel>
                  <Input
                    id="verify-token"
                    type="text"
                    placeholder="Paste verification token"
                    aria-invalid={
                      Boolean(verifyForm.formState.errors.token) || undefined
                    }
                    disabled={verifyMutation.isPending}
                    className="font-mono text-xs"
                    {...verifyForm.register("token")}
                  />
                  <FieldDescription>
                    In development mode, copy the token printed in the backend terminal.
                  </FieldDescription>
                  {verifyForm.formState.errors.token && (
                    <FieldError>
                      {verifyForm.formState.errors.token.message}
                    </FieldError>
                  )}
                </Field>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={verifyMutation.isPending}
                >
                  {verifyMutation.isPending && <Spinner data-icon="inline-start" />}
                  {verifyMutation.isPending ? "Verifying..." : "Verify email"}
                </Button>
              </FieldGroup>
            </form>

            <Separator />

            <form onSubmit={resendForm.handleSubmit(onResendSubmit)} noValidate>
              <FieldGroup>
                <Field
                  data-invalid={
                    Boolean(resendForm.formState.errors.email) || undefined
                  }
                >
                  <FieldLabel htmlFor="resend-email">Need a new link?</FieldLabel>
                  <Input
                    id="resend-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@gonabase.com"
                    aria-invalid={
                      Boolean(resendForm.formState.errors.email) || undefined
                    }
                    disabled={resendMutation.isPending}
                    {...resendForm.register("email")}
                  />
                  {resendForm.formState.errors.email && (
                    <FieldError>
                      {resendForm.formState.errors.email.message}
                    </FieldError>
                  )}
                </Field>

                <Button
                  type="submit"
                  variant="outline"
                  className="w-full"
                  disabled={resendMutation.isPending}
                >
                  {resendMutation.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <MailIcon data-icon="inline-start" />
                  )}
                  {resendMutation.isPending
                    ? "Sending..."
                    : "Resend verification email"}
                </Button>
              </FieldGroup>
            </form>
          </>
        )}
      </CardContent>

      <CardFooter className="justify-center border-t pt-4 text-sm text-muted-foreground">
        <Link
          href="/login"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Back to sign in
        </Link>
      </CardFooter>
    </Card>
  )
}

export default function VerifyEmailPage() {
  return (
    <AuthShell>
      <React.Suspense
        fallback={
          <Card>
            <CardContent className="flex flex-col gap-3 pt-6">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        }
      >
        <VerifyEmailContent />
      </React.Suspense>
    </AuthShell>
  )
}
