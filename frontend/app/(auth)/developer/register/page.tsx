"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { AlertCircleIcon, Code2Icon } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { PasswordInput } from "@/components/auth/password-input"
import { PublicOnlyRoute } from "@/components/auth/route-guards"
import { ApiClientError, developerApi } from "@/lib/api"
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

export default function DeveloperRegisterPage() {
  const router = useRouter()
  const [name, setName] = React.useState("")
  const [companyName, setCompanyName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)
  const [formError, setFormError] = React.useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    setSubmitting(true)
    try {
      await developerApi.registerDeveloper({
        name: name.trim(),
        email: email.trim(),
        password,
        ...(companyName.trim() ? { companyName: companyName.trim() } : {}),
      })
      toast.success("Developer account created. Verify your email to sign in.")
      router.push(`/verify-email?email=${encodeURIComponent(email.trim())}`)
    } catch (err) {
      setFormError(
        err instanceof ApiClientError
          ? err.message
          : "Could not register developer account.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PublicOnlyRoute>
      <AuthShell>
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Code2Icon className="size-5 text-primary" aria-hidden="true" />
              Developer registration
            </CardTitle>
            <CardDescription>
              Create a GoNaBase developer account to issue API keys and integrate
              authentication into your applications.
            </CardDescription>
          </CardHeader>

          <form onSubmit={(e) => void handleSubmit(e)}>
            <CardContent className="space-y-4">
              {formError && (
                <Alert variant="destructive">
                  <AlertCircleIcon className="size-4" aria-hidden="true" />
                  <AlertTitle>Registration failed</AlertTitle>
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="dev-name">Full name</FieldLabel>
                  <Input
                    id="dev-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    required
                    autoFocus
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="dev-company">
                    Company or project (optional)
                  </FieldLabel>
                  <Input
                    id="dev-company"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Acme Labs"
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="dev-email">Work email</FieldLabel>
                  <Input
                    id="dev-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@acmelabs.io"
                    required
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="dev-password">Password</FieldLabel>
                  <PasswordInput
                    id="dev-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <FieldDescription>
                    At least 10 characters with uppercase, lowercase, number, and symbol.
                  </FieldDescription>
                </Field>
              </FieldGroup>
            </CardContent>

            <CardFooter className="flex flex-col gap-3">
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting && <Spinner data-icon="inline-start" />}
                Create developer account
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Already have an account?{" "}
                <Link href="/login" className="font-medium text-primary hover:underline">
                  Sign in
                </Link>
              </p>
            </CardFooter>
          </form>
        </Card>
      </AuthShell>
    </PublicOnlyRoute>
  )
}
