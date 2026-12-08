"use client"

import { DatabaseIcon, ShieldCheckIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface LoaderScreenProps {
  title?: string
  subtitle?: string
  className?: string
}

export function LoaderScreen({
  title = "GoNaBase",
  subtitle = "Verifying encrypted session…",
  className,
}: LoaderScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={subtitle}
      className={cn(
        "relative flex min-h-svh items-center justify-center overflow-hidden bg-background px-6 py-12 text-foreground",
        className,
      )}
    >
      {/* Subtle radial glow & grid backdrop */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_40%,oklch(0.55_0.18_262/0.14),transparent)] dark:bg-[radial-gradient(ellipse_60%_45%_at_50%_40%,oklch(0.62_0.18_258/0.2),transparent)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:48px_48px] opacity-30 [mask-image:radial-gradient(ellipse_65%_60%_at_50%_50%,#000_25%,transparent_100%)]" />
      </div>

      <div className="relative flex w-full max-w-sm flex-col items-center rounded-2xl border bg-card/80 px-8 py-10 text-center shadow-xl shadow-primary/5 backdrop-blur-md">
        {/* Orbital brand emblem */}
        <div className="relative mb-6 flex size-20 items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border border-primary/25 motion-safe:animate-ping motion-safe:[animation-duration:2.6s]"
          />
          <span
            aria-hidden="true"
            className="absolute inset-1.5 rounded-full border-2 border-dashed border-primary/40 motion-safe:animate-spin motion-safe:[animation-duration:9s]"
          />
          <div className="relative flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/25">
            <DatabaseIcon className="size-6" aria-hidden="true" />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-center gap-1.5">
            <h2 className="text-base font-semibold tracking-tight">{title}</h2>
            <ShieldCheckIcon className="size-4 text-primary" aria-hidden="true" />
          </div>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>

        {/* Indeterminate shimmer bar */}
        <div
          aria-hidden="true"
          className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-muted"
        >
          <div className="animate-loader-bar h-full w-2/5 rounded-full bg-gradient-to-r from-primary/60 via-primary to-primary/60 motion-reduce:w-full motion-reduce:animate-none" />
        </div>

        {/* Subtle status metadata */}
        <div className="mt-5 flex items-center gap-3 font-mono text-[10px] tracking-wider text-muted-foreground/80 uppercase">
          <span>Argon2id</span>
          <span aria-hidden="true">·</span>
          <span>HttpOnly</span>
          <span aria-hidden="true">·</span>
          <span>RBAC</span>
        </div>
      </div>
    </div>
  )
}
