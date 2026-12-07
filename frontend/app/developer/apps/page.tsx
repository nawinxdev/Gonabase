"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  ArrowRightIcon,
  CheckIcon,
  Code2Icon,
  CopyIcon,
  KeyRoundIcon,
  PlusIcon,
  RocketIcon,
} from "lucide-react"
import { ApiClientError } from "@/lib/api"
import { useAuth } from "@/context/auth-context"
import {
  useCreateApplicationMutation,
  useDeveloperAppsQuery,
  useEnrollDeveloperMutation,
} from "@/hooks/use-developer-queries"
import type { AppEnvironment } from "@/types/auth"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { formatDateTime } from "@/components/dashboard/format"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

function CopyableKeyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = React.useState(false)
  async function handleCopy() {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    toast.success(`${label} copied.`)
    setTimeout(() => setCopied(false), 1800)
  }
  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <Input readOnly value={value} className="font-mono text-xs" />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => void handleCopy()}
          aria-label={`Copy ${label}`}
        >
          {copied ? <CheckIcon className="size-4 text-primary" /> : <CopyIcon className="size-4" />}
        </Button>
      </div>
    </div>
  )
}

export default function DeveloperAppsPage() {
  const { user } = useAuth()
  const isDeveloper = Boolean(user?.isDeveloper)

  const appsQuery = useDeveloperAppsQuery(isDeveloper)
  const enrollMutation = useEnrollDeveloperMutation()
  const createAppMutation = useCreateApplicationMutation()

  const [companyName, setCompanyName] = React.useState("")
  const [createOpen, setCreateOpen] = React.useState(false)
  const [appName, setAppName] = React.useState("")
  const [environment, setEnvironment] = React.useState<AppEnvironment>("development")
  const [description, setDescription] = React.useState("")
  const [createdKeys, setCreatedKeys] = React.useState<{
    appName: string
    publishableKey: string
    secretKey: string
  } | null>(null)

  async function handleEnroll(e: React.FormEvent) {
    e.preventDefault()
    try {
      await enrollMutation.mutateAsync(companyName.trim() || undefined)
      toast.success("Developer mode enabled.")
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not enable developer mode.",
      )
    }
  }

  async function handleCreateApp(e: React.FormEvent) {
    e.preventDefault()
    if (appName.trim().length < 2) return
    try {
      const res = await createAppMutation.mutateAsync({
        name: appName.trim(),
        environment,
        ...(description.trim() ? { description: description.trim() } : {}),
      })
      setCreateOpen(false)
      setAppName("")
      setDescription("")
      setCreatedKeys({
        appName: res.data.application.name,
        publishableKey: res.data.publishableKey.publishableKey ?? "",
        secretKey: res.data.secretKey.rawSecretKey,
      })
      toast.success(`Created ${res.data.application.name}.`)
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not create application.",
      )
    }
  }

  return (
    <WorkspaceShell
      section="Developer Platform"
      title="Applications & API Keys"
      description="Register client applications, issue publishable & secret keys, and monitor auth telemetry."
    >
      {!isDeveloper ? (
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <RocketIcon className="size-5 text-primary" aria-hidden="true" />
              Enable Developer Mode
            </CardTitle>
            <CardDescription>
              Turn your GoNaBase account into a reusable authentication platform to create
              client apps, issue API keys, and enforce allowed domains.
            </CardDescription>
          </CardHeader>
          <form onSubmit={(e) => void handleEnroll(e)}>
            <CardContent>
              <Field>
                <FieldLabel htmlFor="enroll-company">
                  Company or studio name (optional)
                </FieldLabel>
                <Input
                  id="enroll-company"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Acme Labs"
                />
                <FieldDescription>
                  You can create unlimited development, staging, and production apps.
                </FieldDescription>
              </Field>
            </CardContent>
            <CardFooter className="border-t pt-4">
              <Button type="submit" disabled={enrollMutation.isPending}>
                {enrollMutation.isPending && <Spinner data-icon="inline-start" />}
                Activate developer portal
              </Button>
            </CardFooter>
          </form>
        </Card>
      ) : appsQuery.isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (appsQuery.data ?? []).length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Code2Icon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>No applications yet</EmptyTitle>
            <EmptyDescription>
              Create your first application to generate publishable and secret API keys,
              configure allowed domains, and inspect auth event logs.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => setCreateOpen(true)}>
              <PlusIcon data-icon="inline-start" aria-hidden="true" />
              Create application
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {appsQuery.data!.length} application
              {appsQuery.data!.length === 1 ? "" : "s"} configured
            </p>
            <Button onClick={() => setCreateOpen(true)}>
              <PlusIcon data-icon="inline-start" aria-hidden="true" />
              New application
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {appsQuery.data!.map((app) => (
              <Card key={app.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="truncate">{app.name}</CardTitle>
                    <Badge
                      variant={app.environment === "production" ? "default" : "secondary"}
                      className="capitalize"
                    >
                      {app.environment}
                    </Badge>
                  </div>
                  <CardDescription className="font-mono text-xs">
                    /{app.slug}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  {app.description && <p className="text-sm text-foreground">{app.description}</p>}
                  <p>
                    Allowed domains: {app.allowedDomains.length} · Redirect URLs:{" "}
                    {app.redirectUrls.length}
                  </p>
                  <p>Created {formatDateTime(app.createdAt)}</p>
                </CardContent>
                <CardFooter className="border-t pt-4">
                  <Button asChild variant="outline" className="w-full justify-between">
                    <Link href={`/developer/apps/${app.id}`}>
                      <span className="flex items-center gap-2">
                        <KeyRoundIcon className="size-4" aria-hidden="true" />
                        Open console
                      </span>
                      <ArrowRightIcon className="size-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create application</DialogTitle>
            <DialogDescription>
              Generates an isolated client application with default publishable and secret
              API keys.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateApp(e)} className="space-y-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="app-name">Application name</FieldLabel>
                <Input
                  id="app-name"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  placeholder="Acme Web Portal"
                  required
                  minLength={2}
                  autoFocus
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="app-env">Environment</FieldLabel>
                <Select
                  value={environment}
                  onValueChange={(v) => setEnvironment(v as AppEnvironment)}
                >
                  <SelectTrigger id="app-env">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="development">Development</SelectItem>
                    <SelectItem value="staging">Staging</SelectItem>
                    <SelectItem value="production">Production</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="app-desc">Description (optional)</FieldLabel>
                <Input
                  id="app-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Customer-facing Next.js web app"
                />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createAppMutation.isPending}>
                {createAppMutation.isPending && <Spinner data-icon="inline-start" />}
                Create application
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(createdKeys)}
        onOpenChange={(open) => {
          if (!open) setCreatedKeys(null)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Save your API keys for {createdKeys?.appName}</DialogTitle>
            <DialogDescription>
              Copy your secret key now. For security, it will never be shown again.
            </DialogDescription>
          </DialogHeader>
          {createdKeys && (
            <div className="space-y-4">
              <CopyableKeyField
                label="Publishable Key (Client SDK)"
                value={createdKeys.publishableKey}
              />
              <CopyableKeyField
                label="Secret API Key (Server-only — shown once)"
                value={createdKeys.secretKey}
              />
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setCreatedKeys(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  )
}
