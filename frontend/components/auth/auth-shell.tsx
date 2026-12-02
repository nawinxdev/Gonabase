"use client"

import * as React from "react"
import Link from "next/link"
import { DatabaseIcon, KeyRoundIcon, ShieldCheckIcon } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { ThemeToggle } from "@/components/auth/theme-toggle"

interface AuthShellProps {
  children: React.ReactNode
}

export function AuthShell({ children }: AuthShellProps) {
  return (
    <div className="grid min-h-svh bg-background lg:grid-cols-[minmax(360px,42%)_1fr]">
      <aside className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <Link
          href="/login"
          className="inline-flex w-fit items-center gap-2.5 text-lg font-semibold tracking-tight"
        >
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary-foreground/15">
            <DatabaseIcon className="size-5" aria-hidden="true" />
          </span>
          <span>GoNaBase</span>
        </Link>

        <div className="flex max-w-md flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight">
              Your backend foundation, secured from the first request.
            </h1>
            <p className="text-sm leading-relaxed text-primary-foreground/80">
              Manage verified accounts, inspect active device sessions, and rotate
              credentials backed by Argon2id hashing and PostgreSQL.
            </p>
          </div>

          <Separator className="bg-primary-foreground/15" />

          <ul className="flex flex-col gap-4 text-sm text-primary-foreground/85">
            <li className="flex items-start gap-3">
              <ShieldCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>Argon2id password hashing with single-use verification tokens.</span>
            </li>
            <li className="flex items-start gap-3">
              <KeyRoundIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                Short-lived access tokens paired with rotating HttpOnly session cookies.
              </span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-primary-foreground/65">GoNaBase Platform</p>
      </aside>

      <main className="relative flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
          <ThemeToggle />
        </div>

        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <DatabaseIcon className="size-5" aria-hidden="true" />
          </span>
          <span className="text-lg font-semibold tracking-tight">GoNaBase</span>
        </div>

        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  )
}
