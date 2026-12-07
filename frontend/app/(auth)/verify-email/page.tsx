"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { CheckCircle2Icon, MailCheckIcon, MailIcon } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import {
  useResendVerificationMutation,
  useVerifyEmailMutation,
} from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import {
  resendVerificationSchema,
  type ResendVerificationFormValues,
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
  const autoVerifyTriggered = React.useRef(false)

  const resendForm = useForm<ResendVerificationFormValues>({
    resolver: zodResolver(resendVerificationSchema),
    defaultValues: { email: initialEmail },
  })

  const submitToken = React.useCallback(
    async (rawToken: string) => {
      try {
        await verifyMutation.mutateAsync(rawToken)
        setVerified(true)
        toast.success("Email verified. You can now sign in.")
      } catch (err) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : "Verification failed. Request a new link."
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
        <CardTitle className="flex items-center gap-2 text-xl">
          {verified ? (
            <CheckCircle2Icon className="size-5 text-primary" aria-hidden="true" />
          ) : (
            <MailCheckIcon className="size-5 text-primary" aria-hidden="true" />
          )}
          {verified ? "Email verified" : "Check your inbox"}
        </CardTitle>
        <CardDescription>
          {verified
            ? "Your email address is confirmed and your account is active."
            : initialToken
              ? "Confirming your verification link..."
              : initialEmail
                ? `We sent a verification link to ${initialEmail}. Click the link in that email to activate your account.`
                : "Click the verification link sent to your email address to activate your account."}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {verified ? (
          <Button className="w-full" onClick={() => router.push("/login")}>
            Sign in
          </Button>
        ) : initialToken && verifyMutation.isPending ? (
          <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
            <Spinner />
            <span>Verifying your email...</span>
          </div>
        ) : (
          <>
            <Separator />

            <form onSubmit={resendForm.handleSubmit(onResendSubmit)} noValidate>
              <FieldGroup>
                <Field
                  data-invalid={
                    Boolean(resendForm.formState.errors.email) || undefined
                  }
                >
                  <FieldLabel htmlFor="resend-email">
                    Didn&apos;t receive the email?
                  </FieldLabel>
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
                    <MailIcon data-icon="inline-start" aria-hidden="true" />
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
