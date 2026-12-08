"use client"

import * as React from "react"
import Link from "next/link"
import {
  ArrowRightIcon,
  Building2Icon,
  CheckIcon,
  Code2Icon,
  CopyIcon,
  DatabaseIcon,
  FingerprintIcon,
  KeyRoundIcon,
  LockKeyholeIcon,
  ShieldCheckIcon,
  TerminalIcon,
} from "lucide-react"
import { ThemeToggle } from "@/components/auth/theme-toggle"
import { LandingPreview } from "@/components/landing/landing-preview"
import { LandingVideoShowcase } from "@/components/landing/landing-video-showcase"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAuth } from "@/context/auth-context"

const SECURITY_PILLARS = [
  { label: "Password Hashing", value: "Argon2id", detail: "Memory-hard per-user salts" },
  { label: "Multi-Factor Auth", value: "TOTP + 30d", detail: "Authenticator & trusted devices" },
  { label: "Session Transport", value: "HttpOnly", detail: "Rotating refresh token cookies" },
  { label: "Tenant Isolation", value: "RBAC Matrix", detail: "Granular per-org permissions" },
]

const FEATURE_CARDS = [
  {
    icon: FingerprintIcon,
    title: "Modern Authentication",
    description:
      "Password, Google & GitHub OAuth, 6-digit Email OTP with brute-force lockout, and single-use Magic Links out of the box.",
    tags: ["OAuth 2.0", "Magic Link", "Email OTP"],
  },
  {
    icon: Building2Icon,
    title: "Multi-Tenant Organizations",
    description:
      "Create isolated tenant workspaces, invite teammates via signed tokens, transfer ownership, and inspect organization audit logs.",
    tags: ["Tenants", "Invitations", "Audit Logs"],
  },
  {
    icon: ShieldCheckIcon,
    title: "MFA, Sessions & Devices",
    description:
      "Enforce TOTP authenticator codes with single-use recovery codes, remember trusted devices for 30 days, and revoke active sessions.",
    tags: ["TOTP MFA", "Device Trust", "Login History"],
  },
  {
    icon: Code2Icon,
    title: "Developer Platform & Keys",
    description:
      "Register client apps, issue scoped publishable & secret API keys, enforce allowed origins/redirects, and monitor API analytics.",
    tags: ["pk_live / sk_live", "CORS Rules", "Analytics"],
  },
]

const QUICKSTART_CURL = `curl -X POST http://localhost:5000/api/v1/sdk/login \\
  -H "Content-Type: application/json" \\
  -H "X-GoNaBase-Publishable-Key: pk_live_your_key" \\
  -d '{"email":"user@company.com","password":"your-strong-password"}'`

export default function LandingPage() {
  const { isAuthenticated, isLoading } = useAuth()
  const [copiedCurl, setCopiedCurl] = React.useState(false)

  async function copyQuickstart() {
    try {
      await navigator.clipboard.writeText(QUICKSTART_CURL)
      setCopiedCurl(true)
      setTimeout(() => setCopiedCurl(false), 1800)
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  }

  return (
    <div className="relative min-h-svh overflow-x-clip bg-background text-foreground">
      {/* Subtle developer grid & radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] overflow-hidden"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_50%_at_50%_-10%,oklch(0.55_0.18_262/0.14),transparent)] dark:bg-[radial-gradient(ellipse_75%_50%_at_50%_-10%,oklch(0.6_0.18_262/0.22),transparent)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:48px_48px] opacity-35 [mask-image:radial-gradient(ellipse_80%_70%_at_50%_0%,#000_40%,transparent_100%)]" />
      </div>

      {/* Sticky Navigation */}
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 font-semibold tracking-tight"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <DatabaseIcon className="size-4" aria-hidden="true" />
            </span>
            <span>GoNaBase</span>
            <Badge variant="secondary" className="hidden font-mono text-[10px] sm:inline-flex">
              v1.0
            </Badge>
          </Link>

          <nav aria-label="Landing navigation" className="hidden items-center gap-6 text-sm md:flex">
            <a
              href="#demo"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Demo
            </a>
            <a
              href="#features"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Features
            </a>
            <a
              href="#security"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Security
            </a>
            <a
              href="#quickstart"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Quickstart
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            {!isLoading && isAuthenticated ? (
              <Button asChild size="sm" className="cursor-pointer px-2.5 sm:px-3">
                <Link href="/dashboard">
                  <span>Dashboard</span>
                  <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm" className="cursor-pointer px-2 sm:px-3">
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm" className="cursor-pointer px-2.5 sm:px-3">
                  <Link href="/register">
                    <span>Get started</span>
                    <ArrowRightIcon className="hidden size-3.5 sm:inline-block" aria-hidden="true" />
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pt-14 pb-16 sm:px-6 sm:pt-20 sm:pb-24">
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="flex min-w-0 flex-col gap-6">
              <div className="inline-flex w-fit items-center gap-2 rounded-full border bg-card/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
                <LockKeyholeIcon className="size-3.5 text-primary" aria-hidden="true" />
                <span>Multi-Tenant Identity &amp; Developer Platform</span>
              </div>

              <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]">
                Authentication &amp; tenant infrastructure, built for production.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Ship OAuth, Argon2id credentials, TOTP MFA, organization RBAC, and scoped
                developer API keys from a unified PostgreSQL-backed platform.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {!isLoading && isAuthenticated ? (
                  <Button asChild size="lg" className="cursor-pointer">
                    <Link href="/dashboard">
                      <span>Open Workspace Console</span>
                      <ArrowRightIcon className="size-4" aria-hidden="true" />
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button asChild size="lg" className="cursor-pointer">
                      <Link href="/register">
                        <span>Start building free</span>
                        <ArrowRightIcon className="size-4" aria-hidden="true" />
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="lg" className="cursor-pointer">
                      <Link href="/login">Sign in to console</Link>
                    </Button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CheckIcon className="size-3.5 text-primary" aria-hidden="true" />
                  Google &amp; GitHub OAuth
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckIcon className="size-3.5 text-primary" aria-hidden="true" />
                  Rotating Refresh Cookies
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckIcon className="size-3.5 text-primary" aria-hidden="true" />
                  Per-Org RBAC &amp; Audit Logs
                </span>
              </div>
            </div>

            <LandingPreview />
          </div>
        </section>

        {/* Security Architecture Strip */}
        <section id="security" className="border-y bg-muted/30">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
            {SECURITY_PILLARS.map((item) => (
              <div key={item.label} className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {item.label}
                </span>
                <span className="font-mono text-xl font-semibold tracking-tight text-foreground">
                  {item.value}
                </span>
                <span className="text-xs text-muted-foreground">{item.detail}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Video / Product Walkthrough Section */}
        <LandingVideoShowcase />

        {/* Features Bento Grid */}
        <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mb-10 max-w-2xl space-y-2">
            <Badge variant="secondary" className="font-mono text-[11px]">
              Platform Capabilities
            </Badge>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Everything your auth &amp; tenant layer needs
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Built with strict security defaults, full session visibility, and a clean
              developer console.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {FEATURE_CARDS.map((feature) => (
              <Card
                key={feature.title}
                className="group relative overflow-hidden border bg-card/80 transition-colors duration-200 hover:border-primary/40"
              >
                <CardHeader className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex size-10 items-center justify-center rounded-xl border bg-primary/10 text-primary">
                      <feature.icon className="size-5" aria-hidden="true" />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {feature.tags.map((tag) => (
                        <Badge
                          key={tag}
                          variant="outline"
                          className="font-mono text-[10px] font-normal"
                        >
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                  <CardDescription className="text-sm leading-relaxed">
                    {feature.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </section>

        {/* Quickstart Snippet */}
        <section id="quickstart" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
          <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
            <div className="grid items-center gap-6 p-6 sm:p-8 lg:grid-cols-[0.9fr_1.1fr]">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-primary">
                  <TerminalIcon className="size-4" aria-hidden="true" />
                  <span>Quickstart API</span>
                </div>
                <h2 className="text-2xl font-semibold tracking-tight">
                  Authenticate from any client in one request
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Create an application in the Developer Console, grab your publishable key,
                  and authenticate users via the GoNaBase SDK endpoints with origin
                  validation and event logging.
                </p>
                <div className="pt-1">
                  <Button asChild variant="outline" size="sm" className="cursor-pointer">
                    <Link href={isAuthenticated ? "/developer/apps" : "/register"}>
                      <KeyRoundIcon className="size-3.5" aria-hidden="true" />
                      <span>Issue your first API key</span>
                    </Link>
                  </Button>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-xl border bg-muted/40">
                <div className="flex items-center justify-between border-b px-4 py-2 text-xs text-muted-foreground">
                  <span className="font-mono">POST /api/v1/sdk/login</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 cursor-pointer px-2 text-xs"
                    onClick={() => void copyQuickstart()}
                  >
                    {copiedCurl ? (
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
                  <code>{QUICKSTART_CURL}</code>
                </pre>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-800 bg-slate-950 px-6 py-10 text-slate-50 sm:flex-row sm:items-center sm:px-10 dark:bg-slate-900">
            <div className="max-w-xl space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Ready to secure your application?
              </h2>
              <p className="text-sm text-slate-300 sm:text-base">
                Create an account in seconds or sign in with Google or GitHub to explore the
                workspace, organization RBAC, and developer console.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                asChild
                size="lg"
                className="cursor-pointer font-medium"
              >
                <Link href={isAuthenticated ? "/dashboard" : "/register"}>
                  <span>{isAuthenticated ? "Open Dashboard" : "Create account"}</span>
                  <ArrowRightIcon className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t bg-muted/20">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <DatabaseIcon className="size-4 text-primary" aria-hidden="true" />
            <span>GoNaBase Identity Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/login" className="transition-colors hover:text-foreground">
              Sign in
            </Link>
            <Link href="/register" className="transition-colors hover:text-foreground">
              Register
            </Link>
            <Link href="/forgot-password" className="transition-colors hover:text-foreground">
              Reset password
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
