"use client"

import * as React from "react"
import { toast } from "sonner"
import {
  CheckIcon,
  CopyIcon,
  GlobeIcon,
  KeyRoundIcon,
  ServerIcon,
  ShieldCheckIcon,
  TerminalIcon,
} from "lucide-react"
import { API_BASE_URL } from "@/lib/api"
import { useAppKeysQuery } from "@/hooks/use-developer-queries"
import type { PublicApplication } from "@/types/auth"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

interface CodeBlockProps {
  title: string
  filename?: string
  code: string
}

function CodeBlock({ title, filename, code }: CodeBlockProps) {
  const [copied, setCopied] = React.useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      toast.success(`Copied ${title}`)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error("Unable to copy to clipboard.")
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-muted/35">
      <div className="flex items-center justify-between border-b bg-muted/50 px-3.5 py-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <TerminalIcon className="size-3.5 text-primary" aria-hidden="true" />
          <span className="font-medium text-foreground">{title}</span>
          {filename ? (
            <Badge variant="outline" className="font-mono text-[10px]">
              {filename}
            </Badge>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 cursor-pointer px-2 text-xs"
          onClick={() => void handleCopy()}
        >
          {copied ? (
            <>
              <CheckIcon className="size-3.5 text-emerald-500" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <CopyIcon className="size-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </Button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground/90">
        <code>{code}</code>
      </pre>
    </div>
  )
}

export function IntegrationGuideTab({ app }: { app: PublicApplication }) {
  const keysQuery = useAppKeysQuery(app.id)

  const activePubKey = React.useMemo(() => {
    const keys = keysQuery.data ?? []
    return (
      keys.find((k) => k.keyType === "publishable" && !k.revokedAt && k.publishableKey)
        ?.publishableKey ?? `pk_${app.environment === "production" ? "live" : app.environment === "staging" ? "stg" : "dev"}_your_publishable_key`
    )
  }, [keysQuery.data, app.environment])

  const activeSecretPrefix = React.useMemo(() => {
    const keys = keysQuery.data ?? []
    const sec = keys.find((k) => k.keyType === "secret" && !k.revokedAt)
    return sec ? `${sec.keyPrefix}...` : "sk_your_secret_key"
  }, [keysQuery.data])

  const sampleOrigin = app.allowedDomains[0] ?? "http://localhost:3001"
  const sampleRedirect = app.redirectUrls[0] ?? `${sampleOrigin}/callback`

  const envSnippet = `# Frontend (.env.local) — safe for browser
NEXT_PUBLIC_GONABASE_URL=${API_BASE_URL}
NEXT_PUBLIC_GONABASE_PUBLISHABLE_KEY=${activePubKey}

# Backend (.env) — keep secret, never expose to browser
GONABASE_URL=${API_BASE_URL}
GONABASE_SECRET_KEY=${activeSecretPrefix}`

  const frontendSdkSnippet = `// Fetch your app config using your Publishable Key
const configRes = await fetch("${API_BASE_URL}/api/v1/sdk/v1/app-config", {
  headers: {
    "X-GoNaBase-Publishable-Key": process.env.NEXT_PUBLIC_GONABASE_PUBLISHABLE_KEY!,
  },
});
const { data: appConfig } = await configRes.json();

// Validate a redirect URI against your Allowed Redirect URLs
const redirectRes = await fetch(
  "${API_BASE_URL}/api/v1/sdk/v1/auth/validate-redirect",
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-GoNaBase-Publishable-Key": process.env.NEXT_PUBLIC_GONABASE_PUBLISHABLE_KEY!,
    },
    body: JSON.stringify({ redirectUri: "${sampleRedirect}" }),
  },
);`

  const loginSnippet = `// Sign in a user via GoNaBase Auth API (with credentials for HttpOnly refresh cookie)
const loginRes = await fetch("${API_BASE_URL}/api/v1/auth/login", {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    email: "user@example.com",
    password: "your-strong-password",
  }),
});
const { data } = await loginRes.json();
// data.accessToken -> send to your backend in Authorization: Bearer <token>`

  const backendVerifySnippet = `// Verify a user's JWT on your backend (requires "auth:read" scope)
const verifyRes = await fetch("${API_BASE_URL}/api/v1/sdk/v1/auth/verify-token", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-API-Key": process.env.GONABASE_SECRET_KEY!,
  },
  body: JSON.stringify({ token: userAccessToken }),
});
const { data: verified } = await verifyRes.json();
// verified.claims -> { userId, sessionId, email, emailVerified, orgId, orgRole }

// Fetch full public user profile (requires "users:read" scope)
const userRes = await fetch(
  \`${API_BASE_URL}/api/v1/sdk/v1/users/\${verified.claims.userId}\`,
  {
    headers: { "X-API-Key": process.env.GONABASE_SECRET_KEY! },
  },
);
const { data: userData } = await userRes.json();`

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg">Integrate {app.name} into your project</CardTitle>
              <CardDescription>
                Pre-configured snippets for your{" "}
                <span className="font-mono font-medium text-foreground">{app.environment}</span>{" "}
                application.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="font-mono text-xs">
              App ID: {app.id.slice(0, 8)}…
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border bg-muted/30 p-3 text-xs">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
              <KeyRoundIcon className="size-3.5 text-primary" aria-hidden="true" />
              <span>1. Copy your keys</span>
            </div>
            <p className="text-muted-foreground">
              Use your <code className="font-mono">pk_*</code> key in browsers and{" "}
              <code className="font-mono">sk_*</code> only on your server.
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3 text-xs">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
              <GlobeIcon className="size-3.5 text-primary" aria-hidden="true" />
              <span>2. Allow your domain</span>
            </div>
            <p className="text-muted-foreground">
              Add your frontend origin in <strong>Domains &amp; Redirects</strong> for CORS.
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3 text-xs">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
              <ShieldCheckIcon className="size-3.5 text-primary" aria-hidden="true" />
              <span>3. Verify tokens server-side</span>
            </div>
            <p className="text-muted-foreground">
              Validate user JWTs via <code className="font-mono">/api/v1/sdk/v1/auth/verify-token</code>.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Step 1 — Add Environment Variables</CardTitle>
          <CardDescription>
            Your active publishable key is pre-filled below. Replace the secret key placeholder with
            the <code className="font-mono">sk_*</code> key saved when you created or rotated it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CodeBlock title="Environment Variables" filename=".env.local / .env" code={envSnippet} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Step 2 — Frontend Config &amp; Redirect Validation
          </CardTitle>
          <CardDescription>
            Call SDK public endpoints from your client app using the{" "}
            <code className="font-mono">X-GoNaBase-Publishable-Key</code> header.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CodeBlock
            title="Frontend SDK Calls"
            filename="client.ts"
            code={frontendSdkSnippet}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Step 3 — Sign Users In</CardTitle>
          <CardDescription>
            Authenticate users against GoNaBase&apos;s auth endpoints (make sure{" "}
            <code className="font-mono">{sampleOrigin}</code> is listed in{" "}
            <code className="font-mono">ALLOWED_ORIGINS</code> on your GoNaBase backend).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CodeBlock title="User Login Request" filename="auth.ts" code={loginSnippet} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ServerIcon className="size-4 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">
              Step 4 — Verify Tokens &amp; Fetch Users on Your Backend
            </CardTitle>
          </div>
          <CardDescription>
            Authenticate server-to-server requests with your Secret Key (
            <code className="font-mono">X-API-Key</code>).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CodeBlock
            title="Backend Verification"
            filename="server-auth.ts"
            code={backendVerifySnippet}
          />
        </CardContent>
      </Card>
    </div>
  )
}
