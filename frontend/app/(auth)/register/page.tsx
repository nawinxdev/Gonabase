"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { AlertCircleIcon } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { OAuthButtons } from "@/components/auth/oauth-buttons"
import { PasswordInput } from "@/components/auth/password-input"
import { PublicOnlyRoute } from "@/components/auth/route-guards"
import { useRegisterMutation } from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import { registerSchema, type RegisterFormValues } from "@/schemas/auth.schemas"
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
import { Spinner } from "@/components/ui/spinner"

export default function RegisterPage() {
  const router = useRouter()
  const registerMutation = useRegisterMutation()
  const [formError, setFormError] = React.useState<string | null>(null)

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  })

  const watchedPassword = form.watch("password")

  async function onSubmit(values: RegisterFormValues) {
    setFormError(null)
    try {
      const res = await registerMutation.mutateAsync({
        email: values.email,
        password: values.password,
        ...(values.name && values.name.length > 0 ? { name: values.name } : {}),
      })
      toast.success("Account created. Check your email for the verification link.")
      router.push(`/verify-email?email=${encodeURIComponent(res.data.user.email)}`)
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === "EMAIL_EXISTS" || err.statusCode === 409) {
          form.setError("email", { message: err.message })
          toast.error(err.message)
        } else if (err.errors.length > 0) {
          for (const fieldErr of err.errors) {
            if (
              fieldErr.field === "email" ||
              fieldErr.field === "password" ||
              fieldErr.field === "name"
            ) {
              form.setError(fieldErr.field, { message: fieldErr.message })
            }
          }
          toast.error("Check the highlighted fields.")
        } else {
          setFormError(err.message)
          toast.error(err.message)
        }
      } else {
        const message = "Unable to create account right now. Try again."
        setFormError(message)
        toast.error(message)
      }
    }
  }

  const isSubmitting = form.formState.isSubmitting || registerMutation.isPending

  return (
    <PublicOnlyRoute>
      <AuthShell>
        <Card className="border-border/80 bg-card/95 shadow-lg shadow-primary/5 backdrop-blur-sm">
          <CardHeader className="space-y-1.5 pb-4">
            <CardTitle className="text-2xl font-semibold tracking-tight">
              Create your account
            </CardTitle>
            <CardDescription>
              Sign up with Google, GitHub, or your email and password.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            <OAuthButtons mode="signup" disabled={isSubmitting} />

            {formError && (
              <Alert variant="destructive">
                <AlertCircleIcon aria-hidden="true" />
                <AlertTitle>Registration failed</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
              <FieldGroup>
                <Field data-invalid={Boolean(form.formState.errors.name) || undefined}>
                  <FieldLabel htmlFor="register-name">Name</FieldLabel>
                  <Input
                    id="register-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Alex Rivera"
                    aria-invalid={Boolean(form.formState.errors.name) || undefined}
                    disabled={isSubmitting}
                    {...form.register("name")}
                  />
                  <FieldDescription>
                    Optional display name for your profile.
                  </FieldDescription>
                  {form.formState.errors.name && (
                    <FieldError>{form.formState.errors.name.message}</FieldError>
                  )}
                </Field>

                <Field data-invalid={Boolean(form.formState.errors.email) || undefined}>
                  <FieldLabel htmlFor="register-email">Email</FieldLabel>
                  <Input
                    id="register-email"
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
                  <FieldLabel htmlFor="register-password">Password</FieldLabel>
                  <PasswordInput
                    id="register-password"
                    autoComplete="new-password"
                    placeholder="Create a strong password"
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
                  <FieldLabel htmlFor="register-confirm-password">
                    Confirm password
                  </FieldLabel>
                  <PasswordInput
                    id="register-confirm-password"
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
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

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting && <Spinner data-icon="inline-start" />}
                  {isSubmitting ? "Creating account..." : "Create account"}
                </Button>
              </FieldGroup>
            </form>
          </CardContent>

          <CardFooter className="justify-center border-t pt-4 text-sm text-muted-foreground">
            <span>
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Sign in
              </Link>
            </span>
          </CardFooter>
        </Card>
      </AuthShell>
    </PublicOnlyRoute>
  )
}
