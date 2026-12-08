"use client"

import * as React from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { CheckCircle2Icon } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { PublicOnlyRoute } from "@/components/auth/route-guards"
import { useForgotPasswordMutation } from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import {
  forgotPasswordSchema,
  type ForgotPasswordFormValues,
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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

export default function ForgotPasswordPage() {
  const forgotMutation = useForgotPasswordMutation()
  const [submittedEmail, setSubmittedEmail] = React.useState<string | null>(null)

  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  })

  async function onSubmit(values: ForgotPasswordFormValues) {
    try {
      await forgotMutation.mutateAsync(values.email)
      setSubmittedEmail(values.email)
      toast.success("Password reset instructions sent.")
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Unable to process password reset right now."
      toast.error(message)
    }
  }

  const isSubmitting = form.formState.isSubmitting || forgotMutation.isPending

  return (
    <PublicOnlyRoute>
      <AuthShell>
        <Card className="border-border/80 bg-card/95 shadow-lg shadow-primary/5 backdrop-blur-sm">
          <CardHeader className="space-y-1.5 pb-4">
            <CardTitle className="text-2xl font-semibold tracking-tight">
              Reset your password
            </CardTitle>
            <CardDescription>
              Enter your account email and we will send a single-use reset link.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {submittedEmail ? (
              <div className="flex flex-col gap-4">
                <Alert>
                  <CheckCircle2Icon aria-hidden="true" />
                  <AlertTitle>Check your email</AlertTitle>
                  <AlertDescription>
                    If an account matches{" "}
                    <span className="font-medium">{submittedEmail}</span>, a password
                    reset link has been sent. Links expire in 1 hour.
                  </AlertDescription>
                </Alert>

                <Button asChild variant="outline" className="w-full">
                  <Link href="/reset-password">Have a reset token? Reset password</Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
                <FieldGroup>
                  <Field
                    data-invalid={Boolean(form.formState.errors.email) || undefined}
                  >
                    <FieldLabel htmlFor="forgot-email">Email</FieldLabel>
                    <Input
                      id="forgot-email"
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

                  <Button type="submit" className="w-full" disabled={isSubmitting}>
                    {isSubmitting && <Spinner data-icon="inline-start" />}
                    {isSubmitting ? "Sending link..." : "Send reset link"}
                  </Button>
                </FieldGroup>
              </form>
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
      </AuthShell>
    </PublicOnlyRoute>
  )
}
