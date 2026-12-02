"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { AlertCircleIcon, MailCheckIcon } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { PasswordInput } from "@/components/auth/password-input"
import { PublicOnlyRoute } from "@/components/auth/route-guards"
import {
  useLoginMutation,
  useResendVerificationMutation,
} from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import { loginSchema, type LoginFormValues } from "@/schemas/auth.schemas"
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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

export default function LoginPage() {
  const router = useRouter()
  const loginMutation = useLoginMutation()
  const resendMutation = useResendVerificationMutation()

  const [formError, setFormError] = React.useState<string | null>(null)
  const [unverifiedEmail, setUnverifiedEmail] = React.useState<string | null>(null)

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  })

  async function onSubmit(values: LoginFormValues) {
    setFormError(null)
    setUnverifiedEmail(null)

    try {
      await loginMutation.mutateAsync(values)
      toast.success("Signed in to GoNaBase.")
      router.replace("/")
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === "EMAIL_NOT_VERIFIED") {
          setUnverifiedEmail(values.email)
          setFormError(err.message)
          toast.error("Verify your email before signing in.")
        } else if (err.errors.length > 0) {
          for (const fieldErr of err.errors) {
            if (fieldErr.field === "email" || fieldErr.field === "password") {
              form.setError(fieldErr.field, { message: fieldErr.message })
            }
          }
          toast.error("Check the highlighted fields.")
        } else {
          setFormError(err.message)
          toast.error(err.message)
        }
      } else {
        const message = "Unable to sign in right now. Try again."
        setFormError(message)
        toast.error(message)
      }
    }
  }

  async function handleResendVerification() {
    if (!unverifiedEmail) return
    try {
      await resendMutation.mutateAsync(unverifiedEmail)
      toast.success("Verification email sent. Check your inbox or backend logs.")
      router.push(`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`)
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Could not resend verification email."
      toast.error(message)
    }
  }

  const isSubmitting = form.formState.isSubmitting || loginMutation.isPending

  return (
    <PublicOnlyRoute>
      <AuthShell>
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Sign in</CardTitle>
            <CardDescription>
              Enter your GoNaBase credentials to access your workspace.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {formError && (
              <Alert variant="destructive">
                <AlertCircleIcon aria-hidden="true" />
                <AlertTitle>
                  {unverifiedEmail ? "Email not verified" : "Sign in failed"}
                </AlertTitle>
                <AlertDescription className="flex flex-col gap-3">
                  <span>{formError}</span>
                  {unverifiedEmail && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleResendVerification}
                        disabled={resendMutation.isPending}
                      >
                        {resendMutation.isPending ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <MailCheckIcon data-icon="inline-start" />
                        )}
                        {resendMutation.isPending
                          ? "Sending..."
                          : "Resend verification"}
                      </Button>
                      <Button asChild type="button" variant="ghost" size="sm">
                        <Link
                          href={`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`}
                        >
                          Enter token
                        </Link>
                      </Button>
                    </div>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
              <FieldGroup>
                <Field data-invalid={Boolean(form.formState.errors.email) || undefined}>
                  <FieldLabel htmlFor="login-email">Email</FieldLabel>
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@gonabase.com"
                    aria-invalid={Boolean(form.formState.errors.email) || undefined}
                    disabled={isSubmitting}
                    {...form.register("email")}
                  />
                  {form.formState.errors.email && (
                    <FieldError>{form.formState.errors.email.message}</FieldError>
                  )}
                </Field>

                <Field
                  data-invalid={Boolean(form.formState.errors.password) || undefined}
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
                    invalid={Boolean(form.formState.errors.password)}
                    disabled={isSubmitting}
                    {...form.register("password")}
                  />
                  {form.formState.errors.password && (
                    <FieldError>{form.formState.errors.password.message}</FieldError>
                  )}
                </Field>

                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting && <Spinner data-icon="inline-start" />}
                  {isSubmitting ? "Signing in..." : "Sign in"}
                </Button>
              </FieldGroup>
            </form>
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
      </AuthShell>
    </PublicOnlyRoute>
  )
}
