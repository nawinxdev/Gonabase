"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { AuthShell } from "@/components/auth/auth-shell"
import { PasswordInput } from "@/components/auth/password-input"
import { useResetPasswordMutation } from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import {
  resetPasswordSchema,
  type ResetPasswordFormValues,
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
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

function ResetPasswordContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const resetMutation = useResetPasswordMutation()
  const urlToken = searchParams.get("token")?.trim() ?? ""

  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: urlToken,
      password: "",
      confirmPassword: "",
    },
  })

  const watchedPassword = form.watch("password")

  async function onSubmit(values: ResetPasswordFormValues) {
    if (!values.token) {
      toast.error("Invalid or missing reset link. Please request a new password reset email.")
      return
    }
    try {
      await resetMutation.mutateAsync({
        token: values.token,
        password: values.password,
      })
      toast.success("Password updated. Sign in with your new password.")
      router.replace("/login")
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.errors.length > 0) {
          let tokenErrMsg: string | null = null
          for (const fieldErr of err.errors) {
            if (fieldErr.field === "password") {
              form.setError("password", { message: fieldErr.message })
            } else if (fieldErr.field === "token") {
              tokenErrMsg = fieldErr.message
            }
          }
          toast.error(tokenErrMsg ?? "Check the highlighted fields.")
        } else {
          toast.error(err.message)
        }
      } else {
        toast.error("Unable to reset password. Request a new link.")
      }
    }
  }

  const isSubmitting = form.formState.isSubmitting || resetMutation.isPending

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Reset password</CardTitle>
        <CardDescription>
          Choose a new password. All existing sessions will be signed out.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {!urlToken ? (
          <div className="flex flex-col gap-3 text-sm text-muted-foreground">
            <p>
              This reset link is missing or expired. Request a new password reset email to
              continue.
            </p>
            <Button asChild className="w-full">
              <Link href="/forgot-password">Request reset link</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <input type="hidden" {...form.register("token")} />
            <FieldGroup>
              <Field
                data-invalid={Boolean(form.formState.errors.password) || undefined}
              >
                <FieldLabel htmlFor="reset-password">New password</FieldLabel>
                <PasswordInput
                  id="reset-password"
                  autoComplete="new-password"
                  placeholder="Enter a new strong password"
                  invalid={Boolean(form.formState.errors.password)}
                  showStrengthChecklist
                  currentValue={watchedPassword}
                  disabled={isSubmitting}
                  {...form.register("password")}
                />
                {form.formState.errors.password && (
                  <FieldError>{form.formState.errors.password.message}</FieldError>
                )}
              </Field>

              <Field
                data-invalid={
                  Boolean(form.formState.errors.confirmPassword) || undefined
                }
              >
                <FieldLabel htmlFor="reset-confirm-password">
                  Confirm new password
                </FieldLabel>
                <PasswordInput
                  id="reset-confirm-password"
                  autoComplete="new-password"
                  placeholder="Re-enter your new password"
                  invalid={Boolean(form.formState.errors.confirmPassword)}
                  disabled={isSubmitting}
                  {...form.register("confirmPassword")}
                />
                {form.formState.errors.confirmPassword && (
                  <FieldError>
                    {form.formState.errors.confirmPassword.message}
                  </FieldError>
                )}
              </Field>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Spinner data-icon="inline-start" />}
                {isSubmitting ? "Resetting password..." : "Reset password"}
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
  )
}

export default function ResetPasswordPage() {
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
        <ResetPasswordContent />
      </React.Suspense>
    </AuthShell>
  )
}
