"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { AlertCircleIcon, ArrowLeftIcon, SparklesIcon } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { MfaChallengeCard } from "@/components/auth/mfa-challenge-card"
import { PublicOnlyRoute } from "@/components/auth/route-guards"
import { useVerifyMagicLinkMutation } from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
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

function MagicLinkContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const verifyMutation = useVerifyMagicLinkMutation()

  const queryToken = searchParams.get("token") ?? ""
  const [tokenInput, setTokenInput] = React.useState(queryToken)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const [mfaChallengeToken, setMfaChallengeToken] = React.useState<string | null>(null)

  const submitToken = React.useCallback(
    async (rawToken: string) => {
      setErrorMsg(null)
      const trimmed = rawToken.trim()
      if (!trimmed) {
        setErrorMsg("Enter or paste your magic sign-in token.")
        return
      }

      try {
        const res = await verifyMutation.mutateAsync(trimmed)
        if (res.data.mfaRequired) {
          setMfaChallengeToken(res.data.challengeToken)
          return
        }
        toast.success("Signed in with magic link.")
        router.replace("/dashboard")
      } catch (err) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : "This magic link is invalid or has expired."
        setErrorMsg(message)
        toast.error(message)
      }
    },
    [verifyMutation, router],
  )

  if (mfaChallengeToken) {
    return (
      <MfaChallengeCard
        challengeToken={mfaChallengeToken}
        onVerified={() => router.replace("/dashboard")}
        onCancel={() => router.replace("/login")}
      />
    )
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2 text-primary">
          <SparklesIcon className="size-5" aria-hidden="true" />
          <CardTitle className="text-xl">Magic link sign-in</CardTitle>
        </div>
        <CardDescription>
          Confirm sign-in with your single-use link token.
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

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submitToken(tokenInput)
          }}
          noValidate
        >
          <FieldGroup>
            <Field data-invalid={Boolean(errorMsg) || undefined}>
              <FieldLabel htmlFor="magic-token">Magic link token</FieldLabel>
              <Input
                id="magic-token"
                type="text"
                className="font-mono text-xs"
                placeholder="Paste token from email or dev logs"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                aria-invalid={Boolean(errorMsg) || undefined}
                disabled={verifyMutation.isPending}
              />
              <FieldDescription>
                Clicking Sign in verifies the token via POST so email link scanners
                cannot consume it prematurely.
              </FieldDescription>
            </Field>

            <Button
              type="submit"
              className="w-full"
              disabled={verifyMutation.isPending}
            >
              {verifyMutation.isPending && <Spinner data-icon="inline-start" />}
              {verifyMutation.isPending ? "Signing in..." : "Complete sign-in"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>

      <CardFooter className="justify-center border-t pt-4">
        <Button asChild variant="ghost" size="sm">
          <Link href="/login">
            <ArrowLeftIcon data-icon="inline-start" />
            Back to sign in
          </Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

export default function MagicLinkPage() {
  return (
    <PublicOnlyRoute>
      <AuthShell>
        <React.Suspense
          fallback={
            <Card>
              <CardContent className="flex items-center justify-center gap-3 py-10 text-sm text-muted-foreground">
                <Spinner />
                <span>Loading magic link...</span>
              </CardContent>
            </Card>
          }
        >
          <MagicLinkContent />
        </React.Suspense>
      </AuthShell>
    </PublicOnlyRoute>
  )
}
