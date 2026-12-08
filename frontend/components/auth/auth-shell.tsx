"use client"

import * as React from "react"
import Link from "next/link"
import {
  ArrowLeftIcon,
  DatabaseIcon,
  FingerprintIcon,
  KeyRoundIcon,
  LockKeyholeIcon,
  ShieldCheckIcon,
} from "lucide-react"
import { ThemeToggle } from "@/components/auth/theme-toggle"

interface AuthShellProps {
  children: React.ReactNode
}

export function AuthShell({ children }: AuthShellProps) {
  return (
    <div className="grid min-h-svh bg-background lg:grid-cols-[minmax(400px,44%)_1fr]">
      {/* Elevated Brand & Security Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-slate-800/80 bg-slate-950 p-10 text-slate-50 lg:flex">
        {/* Subtle radial glow & dot grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,oklch(0.55_0.18_262/0.28),transparent_55%),radial-gradient(circle_at_85%_85%,oklch(0.55_0.15_235/0.18),transparent_50%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:24px_24px] opacity-60"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex w-fit items-center gap-2.5 text-lg font-semibold tracking-tight text-white transition-opacity hover:opacity-90"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <DatabaseIcon className="size-5" aria-hidden="true" />
            </span>
            <span>GoNaBase</span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
          >
            <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>

        <div className="relative z-10 flex max-w-md flex-col gap-6">
          <div className="flex flex-col gap-3">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-primary/30 bg-primary/15 px-2.5 py-0.5 text-[11px] font-medium text-blue-200">
              <LockKeyholeIcon className="size-3" aria-hidden="true" />
              Production Identity Layer
            </span>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white">
              Your backend foundation, secured from the first request.
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Manage verified accounts, multi-tenant organizations, active device
              sessions, and scoped API keys backed by Argon2id and PostgreSQL.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-4 backdrop-blur-md">
            <ul className="flex flex-col gap-3.5 text-xs text-slate-300">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/20 text-blue-300">
                  <ShieldCheckIcon className="size-3.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium text-slate-100">Argon2id &amp; Single-Use Tokens</p>
                  <p className="text-slate-400">
                    Memory-hard password hashing with cryptographic verification.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/20 text-blue-300">
                  <KeyRoundIcon className="size-3.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium text-slate-100">Rotating HttpOnly Sessions</p>
                  <p className="text-slate-400">
                    Short-lived JWTs paired with reuse-detected refresh cookies.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/20 text-blue-300">
                  <FingerprintIcon className="size-3.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium text-slate-100">TOTP MFA &amp; Device Trust</p>
                  <p className="text-slate-400">
                    Authenticator verification, recovery codes, and 30-day device trust.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
          <span>GoNaBase Identity Platform</span>
          <span className="font-mono text-[11px] text-slate-500">PostgreSQL · OAuth 2.0</span>
        </div>
      </aside>

      {/* Right Auth Form Canvas */}
      <main className="relative flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_45%_at_50%_0%,oklch(0.55_0.16_262/0.07),transparent)] dark:bg-[radial-gradient(ellipse_60%_45%_at_50%_0%,oklch(0.6_0.18_262/0.12),transparent)]"
        />

        <div className="absolute top-4 right-4 left-4 flex items-center justify-between sm:top-6 sm:right-6 sm:left-auto sm:justify-end sm:gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-semibold tracking-tight lg:hidden"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <DatabaseIcon className="size-4" aria-hidden="true" />
            </span>
            <span>GoNaBase</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground lg:hidden"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
              <span>Home</span>
            </Link>
            <ThemeToggle />
          </div>
        </div>

        <div className="mt-8 w-full max-w-[440px] lg:mt-0">{children}</div>
      </main>
    </div>
  )
}
