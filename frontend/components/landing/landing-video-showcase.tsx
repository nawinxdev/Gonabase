"use client"

import * as React from "react"
import {
  CheckCircle2Icon,
  FilmIcon,
  KeyRoundIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  UsersIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

const DEMO_SCENES = [
  {
    id: "auth",
    step: "01",
    title: "Credentials, OAuth & Magic Links",
    durationLabel: "0:00 – 0:08",
    badge: "POST /api/v1/auth/login",
    icon: ShieldCheckIcon,
    headline: "Unified sign-in with Argon2id + OAuth 2.0",
    lines: [
      { key: "provider", value: '"google" | "github" | "password" | "otp"' },
      { key: "hashing", value: '"argon2id (m=65536, t=3, p=4)"' },
      { key: "cookie", value: '"HttpOnly; SameSite=Lax; Rotating"' },
    ],
  },
  {
    id: "mfa",
    step: "02",
    title: "TOTP MFA & Trusted Devices",
    durationLabel: "0:08 – 0:16",
    badge: "POST /api/v1/mfa/verify",
    icon: CheckCircle2Icon,
    headline: "Enforce authenticator codes with 30-day device trust",
    lines: [
      { key: "challenge", value: '"totp_6_digit | recovery_code"' },
      { key: "deviceTrust", value: '"30d signed device token"' },
      { key: "status", value: '"200 OK · Session Elevated"' },
    ],
  },
  {
    id: "rbac",
    step: "03",
    title: "Multi-Tenant Organizations & RBAC",
    durationLabel: "0:16 – 0:24",
    badge: "GET /api/v1/orgs/:orgId/members",
    icon: UsersIcon,
    headline: "Isolated tenant workspaces with granular permissions",
    lines: [
      { key: "tenant", value: '"org_01J9X7K0A2B3C (Acme Corp)"' },
      { key: "role", value: '"owner -> org:roles:manage = true"' },
      { key: "auditLog", value: '"Recorded · IP & UA fingerprinted"' },
    ],
  },
  {
    id: "sdk",
    step: "04",
    title: "Developer Keys & Origin Enforcement",
    durationLabel: "0:24 – 0:32",
    badge: "POST /api/v1/sdk/login",
    icon: KeyRoundIcon,
    headline: "Scoped pk_live / sk_live keys with CORS allowlists",
    lines: [
      { key: "publishableKey", value: '"pk_live_9f4a...c81e"' },
      { key: "allowedOrigin", value: '"https://app.acme.io (verified)"' },
      { key: "latency", value: '"14ms · JWT issued"' },
    ],
  },
] as const

interface LandingVideoShowcaseProps {
  videoSrc?: string
}

export function LandingVideoShowcase({
  videoSrc = process.env.NEXT_PUBLIC_LANDING_VIDEO_URL || "/videos/demo.mp4",
}: LandingVideoShowcaseProps) {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const videoRef = React.useRef<HTMLVideoElement>(null)

  const [hasVideoFile, setHasVideoFile] = React.useState(false)
  const [isPlaying, setIsPlaying] = React.useState(false)
  const [isMuted, setIsMuted] = React.useState(true)
  const [progress, setProgress] = React.useState(0)
  const [activeScene, setActiveScene] = React.useState(0)
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(false)

  // Only mount <video> if the configured video source actually exists
  React.useEffect(() => {
    if (!videoSrc) {
      return
    }

    const controller = new AbortController()
    fetch(videoSrc, { method: "HEAD", signal: controller.signal })
      .then((res) => {
        const contentType = res.headers.get("content-type") ?? ""
        if (res.ok && (!contentType || contentType.startsWith("video/"))) {
          setHasVideoFile(true)
        } else {
          setHasVideoFile(false)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setHasVideoFile(false)
        }
      })

    return () => controller.abort()
  }, [videoSrc])

  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => {
      setPrefersReducedMotion(mq.matches)
      if (!mq.matches) {
        setIsPlaying(true)
      }
    }
    update()
    mq.addEventListener("change", update)
    return () => mq.removeEventListener("change", update)
  }, [])

  // Pause playback when scrolled offscreen
  React.useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) {
          setIsPlaying(false)
          videoRef.current?.pause()
        } else if (!prefersReducedMotion) {
          setIsPlaying(true)
          if (hasVideoFile) {
            void videoRef.current?.play().catch(() => {
              setIsPlaying(false)
            })
          }
        }
      },
      { threshold: 0.25 },
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [hasVideoFile, prefersReducedMotion])

  // Simulated walkthrough timer when no local/remote video file is present
  React.useEffect(() => {
    if (hasVideoFile || !isPlaying) return

    const interval = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + 1.25
        if (next >= 100) {
          setActiveScene((s) => (s + 1) % DEMO_SCENES.length)
          return 0
        }
        return next
      })
    }, 50)

    return () => window.clearInterval(interval)
  }, [hasVideoFile, isPlaying])

  const togglePlay = () => {
    if (hasVideoFile && videoRef.current) {
      if (videoRef.current.paused) {
        void videoRef.current.play().catch(() => {
          setHasVideoFile(false)
          setIsPlaying(false)
        })
        setIsPlaying(true)
      } else {
        videoRef.current.pause()
        setIsPlaying(false)
      }
      return
    }
    setIsPlaying((prev) => !prev)
  }

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !isMuted
    }
    setIsMuted((prev) => !prev)
  }

  const handleRestart = () => {
    if (hasVideoFile && videoRef.current) {
      videoRef.current.currentTime = 0
      void videoRef.current.play().catch(() => {
        setHasVideoFile(false)
        setIsPlaying(false)
      })
      setIsPlaying(true)
      return
    }
    setActiveScene(0)
    setProgress(0)
    setIsPlaying(true)
  }

  const scene = DEMO_SCENES[activeScene]
  const SceneIcon = scene.icon

  return (
    <section
      id="demo"
      aria-labelledby="demo-heading"
      className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20"
    >
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="max-w-2xl space-y-2">
          <Badge variant="secondary" className="gap-1.5 font-mono text-[11px]">
            <FilmIcon className="size-3 text-primary" aria-hidden="true" />
            <span>Platform Walkthrough</span>
          </Badge>
          <h2 id="demo-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
            See GoNaBase in action
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Watch how authentication, MFA device trust, multi-tenant RBAC, and developer API keys
            fit together in one console.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={togglePlay}
            className="cursor-pointer"
          >
            {isPlaying ? (
              <>
                <PauseIcon className="size-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <PlayIcon className="size-3.5" aria-hidden="true" />
                <span>Play demo</span>
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleRestart}
            aria-label="Restart demo"
            className="size-8 cursor-pointer"
          >
            <RotateCcwIcon className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative overflow-hidden rounded-2xl border bg-card/90 shadow-xl shadow-primary/10 backdrop-blur-md"
      >
        {/* Top window bar */}
        <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-border" />
              <span className="size-2.5 rounded-full bg-border" />
              <span className="size-2.5 rounded-full bg-border" />
            </span>
            <span className="ml-2 font-mono text-[11px]">gonabase-walkthrough.mp4</span>
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">
            {hasVideoFile ? "HD Video" : "Interactive Preview"}
          </Badge>
        </div>

        {/* Video or Interactive Fallback Stage */}
        <div
          className="relative aspect-video w-full overflow-hidden bg-slate-950 text-slate-50"
          data-cursor-label={isPlaying ? "Pause" : "Play"}
        >
          {hasVideoFile ? (
            <>
              <video
                ref={videoRef}
                src={videoSrc}
                muted={isMuted}
                loop
                playsInline
                preload="metadata"
                aria-label="GoNaBase platform walkthrough video"
                onClick={togglePlay}
                onError={() => setHasVideoFile(false)}
                onTimeUpdate={(e) => {
                  const vid = e.currentTarget
                  if (vid.duration > 0) {
                    setProgress((vid.currentTime / vid.duration) * 100)
                  }
                }}
                className="h-full w-full cursor-pointer object-cover"
              />

              {/* Video overlay controls */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent px-4 pt-10 pb-3">
                <div className="pointer-events-auto flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    onClick={togglePlay}
                    aria-label={isPlaying ? "Pause video" : "Play video"}
                    className="size-8 cursor-pointer rounded-full"
                  >
                    {isPlaying ? (
                      <PauseIcon className="size-3.5" aria-hidden="true" />
                    ) : (
                      <PlayIcon className="size-3.5" aria-hidden="true" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={toggleMute}
                    aria-label={isMuted ? "Unmute video" : "Mute video"}
                    className="size-8 cursor-pointer rounded-full text-slate-200 hover:bg-white/10 hover:text-white"
                  >
                    {isMuted ? (
                      <VolumeXIcon className="size-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2Icon className="size-3.5" aria-hidden="true" />
                    )}
                  </Button>
                </div>

                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            </>
          ) : (
            <div
              onClick={togglePlay}
              role="button"
              tabIndex={0}
              aria-label={isPlaying ? "Pause interactive demo" : "Play interactive demo"}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  togglePlay()
                }
              }}
              className="relative flex h-full w-full cursor-pointer flex-col justify-between p-5 sm:p-8"
            >
              {/* Ambient stage glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_20%,oklch(0.55_0.18_262/0.28),transparent)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:36px_36px]"
              />

              {/* Top stage header */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-slate-200 backdrop-blur-sm">
                  <span
                    className={`size-2 rounded-full ${
                      isPlaying ? "bg-emerald-400 motion-safe:animate-pulse" : "bg-amber-400"
                    }`}
                  />
                  <span className="font-mono">
                    Scene {scene.step} / 0{DEMO_SCENES.length}
                  </span>
                </div>
                <span className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] text-slate-300">
                  {scene.badge}
                </span>
              </div>

              {/* Center animated scene card */}
              <div className="relative z-10 my-auto grid items-center gap-6 lg:grid-cols-[1fr_1.1fr]">
                <div className="space-y-3">
                  <div className="inline-flex size-11 items-center justify-center rounded-xl border border-primary/40 bg-primary/20 text-primary-foreground">
                    <SceneIcon className="size-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                    {scene.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-300">{scene.headline}</p>
                </div>

                <div className="rounded-xl border border-white/10 bg-slate-900/90 p-4 font-mono text-xs shadow-2xl">
                  <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2 text-[11px] text-slate-400">
                    <span>runtime_trace.json</span>
                    <span>{scene.durationLabel}</span>
                  </div>
                  <div className="space-y-2">
                    {scene.lines.map((line) => (
                      <div key={line.key} className="flex flex-wrap gap-x-2">
                        <span className="text-sky-400">{line.key}:</span>
                        <span className="text-emerald-300">{line.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bottom timeline controls */}
              <div
                className="relative z-10 flex flex-col gap-3"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="grid grid-cols-4 gap-2">
                  {DEMO_SCENES.map((item, idx) => {
                    const isActive = idx === activeScene
                    const isDone = idx < activeScene
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveScene(idx)
                          setProgress(0)
                        }}
                        className="group cursor-pointer space-y-1.5 text-left"
                      >
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                          <div
                            className="h-full rounded-full bg-primary transition-[width] duration-75"
                            style={{
                              width: isDone ? "100%" : isActive ? `${progress}%` : "0%",
                            }}
                          />
                        </div>
                        <span
                          className={`hidden truncate text-[11px] font-medium sm:block ${
                            isActive
                              ? "text-white"
                              : "text-slate-400 transition-colors group-hover:text-slate-200"
                          }`}
                        >
                          {item.step}. {item.title}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
