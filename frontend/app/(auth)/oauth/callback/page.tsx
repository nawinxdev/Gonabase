"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { AlertCircleIcon, ArrowLeftIcon, CheckCircle2Icon } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { MfaChallengeCard } from "@/components/auth/mfa-challenge-card"
import { useAuth } from "@/context/auth-context"
import { useOAuthExchangeMutation } from "@/hooks/use-auth-queries"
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
import { Spinner } from "@/components/ui/spinner"

function OAuthCallbackContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { refreshProfile } = useAuth()
  const exchangeMutation = useOAuthExchangeMutation()

  const code = searchParams.get("code")
  const linkedProvider = searchParams.get("linked")
  const errorParam = searchParams.get("error")

  const [mfaChallengeToken, setMfaChallengeToken] = React.useState<string | null>(null)
  const [exchangeError, setExchangeError] = React.useState<string | null>(null)
  const [linkedDone, setLinkedDone] = React.useState(false)
  const attemptedRef = React.useRef(false)

  const missingCodeError =
    !linkedProvider && !errorParam && !code ? "Missing OAuth authorization code." : null
  const errorMsg = exchangeError ?? errorParam ?? missingCodeError

  React.useEffect(() => {
    if (attemptedRef.current) return

    if (linkedProvider) {
      attemptedRef.current = true
      void (async () => {
        try {
          await refreshProfile()
        } catch {
          // User may navigate back to dashboard where profile refreshes
        }
        setLinkedDone(true)
        toast.success(`Connected ${linkedProvider} to your GoNaBase account.`)
        router.replace("/dashboard")
      })()
      return
    }

    if (errorParam || !code) {
      attemptedRef.current = true
      return
    }

    attemptedRef.current = true
    void (async () => {
      try {
        const res = await exchangeMutation.mutateAsync(code)
        if (res.data.mfaRequired) {
          setMfaChallengeToken(res.data.challengeToken)
          return
        }
        toast.success("Signed in to GoNaBase.")
        router.replace("/dashboard")
      } catch (err) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : "Could not complete OAuth sign-in."
        setExchangeError(message)
        toast.error(message)
      }
    })()
  }, [code, linkedProvider, errorParam, exchangeMutation, refreshProfile, router])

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
        <CardTitle className="text-xl">
          {errorMsg
            ? "OAuth sign-in failed"
            : linkedDone
              ? "Account linked"
              : "Completing sign-in"}
        </CardTitle>
        <CardDescription>
          {errorMsg
            ? "We could not finish authenticating with your provider."
            : "Verifying your OAuth session securely."}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {errorMsg ? (
          <Alert variant="destructive">
            <AlertCircleIcon aria-hidden="true" />
            <AlertTitle>Authentication error</AlertTitle>
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        ) : linkedDone ? (
          <Alert>
            <CheckCircle2Icon aria-hidden="true" />
            <AlertTitle>Connected</AlertTitle>
            <AlertDescription>
              Redirecting back to your GoNaBase security workspace.
            </AlertDescription>
          </Alert>
        ) : (
          <div className="flex items-center justify-center gap-3 py-6 text-sm text-muted-foreground">
            <Spinner />
            <span>Exchanging OAuth code...</span>
          </div>
        )}
      </CardContent>

      {errorMsg && (
        <CardFooter className="justify-center border-t pt-4">
          <Button asChild variant="outline" className="w-full">
            <Link href="/login">
              <ArrowLeftIcon data-icon="inline-start" />
              Back to sign in
            </Link>
          </Button>
        </CardFooter>
      )}
    </Card>
  )
}

export default function OAuthCallbackPage() {
  return (
    <AuthShell>
      <React.Suspense
        fallback={
          <Card>
            <CardContent className="flex items-center justify-center gap-3 py-10 text-sm text-muted-foreground">
              <Spinner />
              <span>Loading OAuth callback...</span>
            </CardContent>
          </Card>
        }
      >
        <OAuthCallbackContent />
      </React.Suspense>
    </AuthShell>
  )
}
