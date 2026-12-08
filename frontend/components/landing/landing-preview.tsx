"use client"

import * as React from "react"
import { CheckIcon, CopyIcon, KeyRoundIcon, LockIcon, ShieldCheckIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

type PreviewTab = "sdk" | "session" | "rbac"

const SDK_SNIPPET = `import { createGoNaBaseClient } from "@gonabase/sdk"

const auth = createGoNaBaseClient({
  baseUrl: "http://localhost:5000",
  publishableKey: "pk_live_9f4a...c81e",
})

const { session, user } = await auth.signInWithPassword({
  email: "dev@acme.io",
  password: "••••••••••••",
})`

const SESSION_SNIPPET = `{
  "sub": "usr_01J9X7K2M4P8Q",
  "sid": "ses_01J9X7K2R9T1W",
  "email": "dev@acme.io",
  "emailVerified": true,
  "orgId": "org_01J9X7K0A2B3C",
  "orgRole": "owner",
  "mfa": "totp_verified"
}`

const RBAC_ROWS = [
  { permission: "org:members:invite", owner: true, admin: true, member: false },
  { permission: "org:roles:manage", owner: true, admin: false, member: false },
  { permission: "org:activity:read", owner: true, admin: true, member: true },
  { permission: "apps:keys:rotate", owner: true, admin: true, member: false },
]

export function LandingPreview() {
  const [tab, setTab] = React.useState<PreviewTab>("sdk")
  const [copied, setCopied] = React.useState(false)

  async function handleCopy() {
    const text = tab === "session" ? SESSION_SNIPPET : SDK_SNIPPET
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  return (
    <div className="relative min-w-0 overflow-hidden rounded-2xl border bg-card/90 shadow-xl shadow-primary/5 backdrop-blur-md">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2.5 sm:px-4">
        <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
        </div>

        <div
          role="tablist"
          aria-label="GoNaBase platform preview"
          className="flex items-center gap-1 rounded-lg bg-background/80 p-0.5 border"
        >
          {(
            [
              { id: "sdk", label: "SDK" },
              { id: "session", label: "JWT Claims" },
              { id: "rbac", label: "RBAC Matrix" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                tab === item.id
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== "rbac" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 cursor-pointer"
            aria-label="Copy snippet"
            onClick={() => void handleCopy()}
          >
            {copied ? (
              <CheckIcon className="size-3.5 text-emerald-500" aria-hidden="true" />
            ) : (
              <CopyIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
            )}
          </Button>
        ) : (
          <div className="w-7" />
        )}
      </div>

      <div className="p-4 sm:p-5">
        {tab === "sdk" && (
          <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-foreground/90">
            <code>{SDK_SNIPPET}</code>
          </pre>
        )}

        {tab === "session" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ShieldCheckIcon className="size-4 text-primary" aria-hidden="true" />
                <span>Verified Access Token Payload</span>
              </div>
              <Badge variant="secondary" className="font-mono text-[11px]">
                HS256 · 15m TTL
              </Badge>
            </div>
            <pre className="overflow-x-auto rounded-lg border bg-muted/35 p-3 font-mono text-xs leading-relaxed text-foreground/90">
              <code>{SESSION_SNIPPET}</code>
            </pre>
          </div>
        )}

        {tab === "rbac" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <KeyRoundIcon className="size-3.5 text-primary" aria-hidden="true" />
                Tenant Permission Enforcement
              </span>
              <span className="font-mono text-[11px]">org_01J9X7K0</span>
            </div>
            <div className="overflow-hidden rounded-lg border">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Permission</th>
                    <th className="px-2.5 py-2 text-center font-medium">Owner</th>
                    <th className="px-2.5 py-2 text-center font-medium">Admin</th>
                    <th className="px-2.5 py-2 text-center font-medium">Member</th>
                  </tr>
                </thead>
                <tbody className="divide-y font-mono text-[11px]">
                  {RBAC_ROWS.map((row) => (
                    <tr key={row.permission} className="bg-card">
                      <td className="px-3 py-2 text-foreground">{row.permission}</td>
                      {[row.owner, row.admin, row.member].map((allowed, idx) => (
                        <td key={idx} className="px-2.5 py-2 text-center">
                          <span
                            className={`inline-flex size-5 items-center justify-center rounded-full ${
                              allowed
                                ? "bg-primary/15 text-primary"
                                : "bg-muted text-muted-foreground/60"
                            }`}
                          >
                            {allowed ? (
                              <CheckIcon className="size-3" aria-hidden="true" />
                            ) : (
                              <LockIcon className="size-2.5" aria-hidden="true" />
                            )}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
