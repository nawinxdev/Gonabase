"use client"

import * as React from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  ActivityIcon,
  ArrowLeftIcon,
  BarChart3Icon,
  BookOpenIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  GlobeIcon,
  KeyRoundIcon,
  PlusIcon,
  RefreshCwIcon,
  SaveIcon,
  SettingsIcon,
  Trash2Icon,
} from "lucide-react"
import { ApiClientError } from "@/lib/api"
import {
  useAppAnalyticsQuery,
  useAppEventsQuery,
  useAppKeysQuery,
  useCreateApiKeyMutation,
  useDeleteAppMutation,
  useDeveloperAppQuery,
  useRevokeApiKeyMutation,
  useRotateApiKeyMutation,
  useUpdateAppDomainsMutation,
  useUpdateAppRedirectsMutation,
  useUpdateAppSettingsMutation,
} from "@/hooks/use-developer-queries"
import type {
  ApiKeyScope,
  ApiKeyType,
  AppEnvironment,
  ApplicationSettings,
  PublicApplication,
} from "@/types/auth"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { IntegrationGuideTab } from "@/components/developer/integration-guide-tab"
import { formatDateTime } from "@/components/dashboard/format"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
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
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const ALL_SCOPES: ApiKeyScope[] = [
  "auth:read",
  "auth:write",
  "users:read",
  "users:write",
  "sessions:read",
  "sessions:revoke",
  "analytics:read",
]

function ApiKeysTab({ appId }: { appId: string }) {
  const keysQuery = useAppKeysQuery(appId)
  const createKeyMutation = useCreateApiKeyMutation(appId)
  const rotateMutation = useRotateApiKeyMutation(appId)
  const revokeMutation = useRevokeApiKeyMutation(appId)

  const [newKeyOpen, setNewKeyOpen] = React.useState(false)
  const [keyName, setKeyName] = React.useState("")
  const [keyType, setKeyType] = React.useState<ApiKeyType>("secret")
  const [scopes, setScopes] = React.useState<ApiKeyScope[]>(["auth:read", "users:read"])
  const [revealedKey, setRevealedKey] = React.useState<{
    name: string
    rawKey: string
  } | null>(null)
  const [copiedId, setCopiedId] = React.useState<string | null>(null)

  async function copyText(id: string, text: string, label: string) {
    await navigator.clipboard.writeText(text)
    setCopiedId(id)
    toast.success(`${label} copied.`)
    setTimeout(() => setCopiedId(null), 1600)
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault()
    if (keyName.trim().length < 2) return
    try {
      const res = await createKeyMutation.mutateAsync({
        name: keyName.trim(),
        keyType,
        scopes,
      })
      setNewKeyOpen(false)
      setKeyName("")
      setRevealedKey({ name: res.data.apiKey.name, rawKey: res.data.rawKey })
      toast.success("API key generated.")
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not generate key.",
      )
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">API Keys</h2>
          <p className="text-xs text-muted-foreground">
            Use publishable keys in browser/mobile clients and secret keys on your backend
            servers.
          </p>
        </div>
        <Button onClick={() => setNewKeyOpen(true)}>
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
          Generate key
        </Button>
      </div>

      <Card>
        <CardContent className="pt-6">
          {keysQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : (
            <div className="w-full overflow-x-auto">
              <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Key / Prefix</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last Used</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(keysQuery.data ?? []).map((k) => (
                  <TableRow key={k.id}>
                    <TableCell className="font-medium">{k.name}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="capitalize">
                        {k.keyType}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="max-w-[220px] truncate" title={k.publishableKey ?? `${k.keyPrefix}••••••`}>
                          {k.publishableKey ? k.publishableKey : `${k.keyPrefix}••••••`}
                        </span>
                        {k.publishableKey && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Copy ${k.name}`}
                            onClick={() =>
                              void copyText(k.id, k.publishableKey!, "Publishable key")
                            }
                          >
                            {copiedId === k.id ? (
                              <CheckIcon className="size-3.5 text-primary" />
                            ) : (
                              <CopyIcon className="size-3.5" />
                            )}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={k.status === "active" ? "default" : "outline"}
                        className="capitalize"
                      >
                        {k.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {k.lastUsedAt ? formatDateTime(k.lastUsedAt) : "Never"}
                    </TableCell>
                    <TableCell className="text-right">
                      {k.status === "active" && (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={rotateMutation.isPending || revokeMutation.isPending}
                            aria-label={`Rotate ${k.name}`}
                            onClick={() =>
                              void rotateMutation
                                .mutateAsync(k.id)
                                .then((res) => {
                                  setRevealedKey({
                                    name: res.data.apiKey.name,
                                    rawKey: res.data.rawKey,
                                  })
                                  toast.success("API key rotated.")
                                })
                                .catch((e) =>
                                  toast.error(
                                    e instanceof ApiClientError
                                      ? e.message
                                      : "Rotate failed.",
                                  ),
                                )
                            }
                          >
                            <RefreshCwIcon className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={rotateMutation.isPending || revokeMutation.isPending}
                            aria-label={`Revoke ${k.name}`}
                            onClick={() =>
                              void revokeMutation
                                .mutateAsync(k.id)
                                .then(() => toast.success("API key revoked."))
                                .catch((e) =>
                                  toast.error(
                                    e instanceof ApiClientError
                                      ? e.message
                                      : "Revoke failed.",
                                  ),
                                )
                            }
                          >
                            <Trash2Icon className="size-4 text-destructive" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={newKeyOpen} onOpenChange={setNewKeyOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Generate API key</DialogTitle>
            <DialogDescription>
              Create a new publishable or secret key with scoped permissions.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateKey(e)} className="space-y-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="key-name">Key name</FieldLabel>
                <Input
                  id="key-name"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="Backend Worker Key"
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="key-type">Key type</FieldLabel>
                <Select
                  value={keyType}
                  onValueChange={(v) => setKeyType(v as ApiKeyType)}
                >
                  <SelectTrigger id="key-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="secret">Secret (Server-only)</SelectItem>
                    <SelectItem value="publishable">Publishable (Client SDK)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>Scopes</FieldLabel>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {ALL_SCOPES.map((s) => (
                    <label key={s} className="flex items-center gap-2 text-xs font-mono">
                      <Checkbox
                        checked={scopes.includes(s)}
                        onCheckedChange={() =>
                          setScopes((prev) =>
                            prev.includes(s)
                              ? prev.filter((x) => x !== s)
                              : [...prev, s],
                          )
                        }
                      />
                      <span>{s}</span>
                    </label>
                  ))}
                </div>
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewKeyOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createKeyMutation.isPending}>
                {createKeyMutation.isPending && <Spinner data-icon="inline-start" />}
                Generate key
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(revealedKey)}
        onOpenChange={(open) => {
          if (!open) setRevealedKey(null)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Copy {revealedKey?.name}</DialogTitle>
            <DialogDescription>
              Store this key securely. Secret keys cannot be viewed again after closing this
              dialog.
            </DialogDescription>
          </DialogHeader>
          {revealedKey && (
            <div className="flex items-center gap-2">
              <Input readOnly value={revealedKey.rawKey} className="font-mono text-xs" />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Copy generated key"
                onClick={() => void copyText("revealed", revealedKey.rawKey, "API key")}
              >
                <CopyIcon className="size-4" />
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setRevealedKey(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function DomainsRedirectsTab({ app }: { app: PublicApplication }) {
  const domainsMutation = useUpdateAppDomainsMutation(app.id)
  const redirectsMutation = useUpdateAppRedirectsMutation(app.id)

  const [domainsDraft, setDomainsDraft] = React.useState<string[] | null>(null)
  const [redirectsDraft, setRedirectsDraft] = React.useState<string[] | null>(null)
  const [newDomain, setNewDomain] = React.useState("")
  const [newRedirect, setNewRedirect] = React.useState("")

  const domains = domainsDraft ?? app.allowedDomains
  const redirects = redirectsDraft ?? app.redirectUrls

  function addDomain() {
    const val = newDomain.trim().replace(/\/$/, "")
    if (!val) return
    if (!domains.includes(val)) {
      setDomainsDraft([...domains, val])
    }
    setNewDomain("")
  }

  function addRedirect() {
    const val = newRedirect.trim()
    if (!val) return
    if (!redirects.includes(val)) {
      setRedirectsDraft([...redirects, val])
    }
    setNewRedirect("")
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <GlobeIcon className="size-4 text-primary" aria-hidden="true" />
            Allowed domains (CORS)
          </CardTitle>
          <CardDescription>
            Origins permitted to make browser requests using this app&apos;s publishable
            key.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              placeholder="https://app.example.com"
              aria-label="Add allowed domain"
            />
            <Button type="button" variant="outline" onClick={addDomain}>
              Add
            </Button>
          </div>
          {domains.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No domain restrictions set (all origins permitted for publishable key).
            </p>
          ) : (
            <div className="space-y-1.5">
              {domains.map((d) => (
                <div
                  key={d}
                  className="flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs font-mono"
                >
                  <span className="truncate">{d}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${d}`}
                    onClick={() => setDomainsDraft(domains.filter((x) => x !== d))}
                  >
                    <Trash2Icon className="size-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
        <CardFooter className="border-t pt-4">
          <Button
            onClick={() =>
              void domainsMutation
                .mutateAsync(domains)
                .then(() => {
                  setDomainsDraft(null)
                  toast.success("Allowed domains saved.")
                })
                .catch((e) =>
                  toast.error(
                    e instanceof ApiClientError ? e.message : "Failed to save domains.",
                  ),
                )
            }
            disabled={domainsMutation.isPending}
          >
            {domainsMutation.isPending && <Spinner data-icon="inline-start" />}
            Save domains
          </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <GlobeIcon className="size-4 text-primary" aria-hidden="true" />
            Allowed redirect URLs
          </CardTitle>
          <CardDescription>
            Callback URLs permitted for OAuth, Magic Link, and verification redirects.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              value={newRedirect}
              onChange={(e) => setNewRedirect(e.target.value)}
              placeholder="https://app.example.com/auth/callback"
              aria-label="Add redirect URL"
            />
            <Button type="button" variant="outline" onClick={addRedirect}>
              Add
            </Button>
          </div>
          {redirects.length === 0 ? (
            <p className="text-xs text-muted-foreground">No redirect URLs configured yet.</p>
          ) : (
            <div className="space-y-1.5">
              {redirects.map((u) => (
                <div
                  key={u}
                  className="flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs font-mono"
                >
                  <span className="truncate">{u}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${u}`}
                    onClick={() => setRedirectsDraft(redirects.filter((x) => x !== u))}
                  >
                    <Trash2Icon className="size-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
        <CardFooter className="border-t pt-4">
          <Button
            onClick={() =>
              void redirectsMutation
                .mutateAsync(redirects)
                .then(() => {
                  setRedirectsDraft(null)
                  toast.success("Redirect URLs saved.")
                })
                .catch((e) =>
                  toast.error(
                    e instanceof ApiClientError ? e.message : "Failed to save redirects.",
                  ),
                )
            }
            disabled={redirectsMutation.isPending}
          >
            {redirectsMutation.isPending && <Spinner data-icon="inline-start" />}
            Save redirect URLs
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}

function AnalyticsTab({ appId }: { appId: string }) {
  const [range, setRange] = React.useState<"24h" | "7d" | "30d">("7d")
  const query = useAppAnalyticsQuery(appId, range)
  const data = query.data

  const maxBucket = Math.max(1, ...(data?.buckets.map((b) => b.total) ?? [1]))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">API usage analytics</h2>
          <p className="text-xs text-muted-foreground">
            Request volume, error rate, and latency across publishable and secret keys.
          </p>
        </div>
        <Select value={range} onValueChange={(v) => setRange(v as "24h" | "7d" | "30d")}>
          <SelectTrigger className="w-36" aria-label="Analytics time range">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="24h">Last 24 hours</SelectItem>
            <SelectItem value="7d">Last 7 days</SelectItem>
            <SelectItem value="30d">Last 30 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {query.isLoading || !data ? (
        <Skeleton className="h-60 w-full rounded-xl" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total requests</CardDescription>
                <CardTitle className="text-2xl">{data.totalRequests}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Pub: {data.publishableRequests} · Sec: {data.secretRequests}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Error rate</CardDescription>
                <CardTitle className="text-2xl">{data.errorRate}%</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                4xx: {data.clientErrorCount} · 5xx: {data.serverErrorCount}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Avg latency</CardDescription>
                <CardTitle className="text-2xl">{data.avgLatencyMs} ms</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Across all SDK calls
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>P95 latency</CardDescription>
                <CardTitle className="text-2xl">{data.p95LatencyMs} ms</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                95th percentile
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3Icon className="size-4 text-primary" aria-hidden="true" />
                  Request volume
                </CardTitle>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-xs bg-primary/80" aria-hidden="true" />
                    Success
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-xs bg-destructive/80" aria-hidden="true" />
                    Errors
                  </span>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {data.buckets.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No API requests recorded in this time window yet.
                </p>
              ) : (
                <div className="flex h-44 items-end gap-2 overflow-x-auto pt-2">
                  {data.buckets.map((b) => {
                    const heightPct = Math.max(8, Math.round((b.total / maxBucket) * 100))
                    const errPct =
                      b.total > 0 ? Math.round((b.errors / b.total) * 100) : 0
                    const dateLabel = new Date(b.bucket).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })
                    return (
                      <div
                        key={b.bucket}
                        className="flex min-w-10 flex-1 flex-col items-center gap-1"
                        aria-label={`${dateLabel}: ${b.total} total requests, ${b.errors} errors`}
                      >
                        <span className="text-[10px] font-medium text-foreground">
                          {b.total}
                        </span>
                        <div className="flex h-28 w-full items-end justify-center">
                          <div
                            className="flex w-full max-w-8 flex-col justify-end overflow-hidden rounded-t bg-primary/80 transition-all"
                            style={{ height: `${heightPct}%` }}
                          >
                            {errPct > 0 && (
                              <div
                                className="w-full bg-destructive/85"
                                style={{ height: `${errPct}%` }}
                              />
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] text-muted-foreground">
                          {dateLabel}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Top endpoints</CardTitle>
            </CardHeader>
            <CardContent>
              {data.topEndpoints.length === 0 ? (
                <p className="text-sm text-muted-foreground">No endpoint data yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Method</TableHead>
                      <TableHead>Endpoint</TableHead>
                      <TableHead className="text-right">Requests</TableHead>
                      <TableHead className="text-right">Avg Latency</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.topEndpoints.map((ep) => (
                      <TableRow key={`${ep.method}:${ep.endpoint}`}>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-xs">
                            {ep.method}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{ep.endpoint}</TableCell>
                        <TableCell className="text-right">{ep.count}</TableCell>
                        <TableCell className="text-right">{ep.avgLatencyMs} ms</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

function EventLogsTab({ appId }: { appId: string }) {
  const [page, setPage] = React.useState(1)
  const [status, setStatus] = React.useState("all")
  const [search, setSearch] = React.useState("")
  const query = useAppEventsQuery(appId, page, status, search)

  const items = query.data?.items ?? []
  const totalPages = query.data?.totalPages ?? 1

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ActivityIcon className="size-4 text-primary" aria-hidden="true" />
              Authentication event logs
            </CardTitle>
            <CardDescription>
              Real-time stream of application auth, key lifecycle, and domain enforcement
              events.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search email or event..."
              className="w-48"
              aria-label="Search event logs"
            />
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-32" aria-label="Filter event status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="success">Success</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="blocked">Blocked</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {query.isLoading ? (
          <Skeleton className="h-56 w-full" />
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No authentication events match the current filter.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actor / Email</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Timestamp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((ev) => (
                <TableRow key={ev.id}>
                  <TableCell className="font-mono text-xs">{ev.eventType}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        ev.status === "success"
                          ? "secondary"
                          : ev.status === "blocked"
                            ? "destructive"
                            : "outline"
                      }
                      className="capitalize"
                    >
                      {ev.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">{ev.email || ev.userId || "—"}</TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                    {ev.reason ||
                      (Object.keys(ev.metadata).length > 0
                        ? JSON.stringify(ev.metadata)
                        : "—")}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(ev.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <CardFooter className="flex items-center justify-between border-t pt-4">
        <span className="text-xs text-muted-foreground">
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeftIcon data-icon="inline-start" aria-hidden="true" />
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            Next
            <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
          </Button>
        </div>
      </CardFooter>
    </Card>
  )
}

function SettingsTab({ app }: { app: PublicApplication }) {
  const router = useRouter()
  const updateMutation = useUpdateAppSettingsMutation(app.id)
  const deleteMutation = useDeleteAppMutation()

  const [nameDraft, setNameDraft] = React.useState<string | null>(null)
  const [envDraft, setEnvDraft] = React.useState<AppEnvironment | null>(null)
  const [settingsDraft, setSettingsDraft] = React.useState<ApplicationSettings | null>(
    null,
  )

  const name = nameDraft ?? app.name
  const environment = envDraft ?? app.environment
  const settings = settingsDraft ?? app.settings

  function toggleSetting(key: keyof ApplicationSettings) {
    setSettingsDraft({
      ...settings,
      [key]: !settings[key],
    })
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    try {
      await updateMutation.mutateAsync({
        name: name.trim(),
        environment,
        settings,
      })
      setNameDraft(null)
      setEnvDraft(null)
      setSettingsDraft(null)
      toast.success("Application settings saved.")
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to save settings.",
      )
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <SettingsIcon className="size-4 text-primary" aria-hidden="true" />
            Application settings
          </CardTitle>
          <CardDescription>
            Configure authentication methods, security policies, and token lifetimes.
          </CardDescription>
        </CardHeader>
        <form onSubmit={(e) => void handleSave(e)}>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="settings-app-name">Application name</FieldLabel>
                <Input
                  id="settings-app-name"
                  value={name}
                  onChange={(e) => setNameDraft(e.target.value)}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="settings-app-env">Environment</FieldLabel>
                <Select
                  value={environment}
                  onValueChange={(v) => setEnvDraft(v as AppEnvironment)}
                >
                  <SelectTrigger id="settings-app-env">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="development">Development</SelectItem>
                    <SelectItem value="staging">Staging</SelectItem>
                    <SelectItem value="production">Production</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-medium">Authentication methods & policies</h3>
              {(
                [
                  ["allowPasswordLogin", "Email & password login"],
                  ["allowOAuth", "OAuth social sign-in (Google / GitHub)"],
                  ["allowPasswordless", "Passwordless (Email OTP & Magic Link)"],
                  ["requireEmailVerification", "Require verified email before login"],
                  ["requireMfa", "Enforce TOTP multi-factor authentication"],
                ] as const
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-lg border px-3.5 py-2.5"
                >
                  <span className="text-sm">{label}</span>
                  <Switch
                    checked={Boolean(settings[key])}
                    onCheckedChange={() => toggleSetting(key)}
                    aria-label={label}
                  />
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="access-ttl">Access token TTL (seconds)</FieldLabel>
                <Input
                  id="access-ttl"
                  type="number"
                  min={60}
                  max={86400}
                  value={settings.accessTokenTtlSeconds}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settings,
                      accessTokenTtlSeconds: Number(e.target.value) || 900,
                    })
                  }
                />
                <FieldDescription>Default: 900 seconds (15 minutes)</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="webhook-url">Webhook URL (optional)</FieldLabel>
                <Input
                  id="webhook-url"
                  type="url"
                  value={settings.webhookUrl ?? ""}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settings,
                      webhookUrl: e.target.value.trim() || null,
                    })
                  }
                  placeholder="https://api.example.com/webhooks/gonabase"
                />
              </Field>
            </div>
          </CardContent>
          <CardFooter className="border-t pt-4">
            <Button type="submit" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <SaveIcon data-icon="inline-start" aria-hidden="true" />
              )}
              Save settings
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-base text-destructive">Delete application</CardTitle>
          <CardDescription>
            Permanently deletes {app.name} and revokes all publishable and secret keys.
          </CardDescription>
        </CardHeader>
        <CardFooter className="border-t pt-4">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={deleteMutation.isPending}>
                <Trash2Icon data-icon="inline-start" aria-hidden="true" />
                Delete application
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {app.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  All API keys, analytics, and event logs for this application will be
                  permanently removed.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() =>
                    void deleteMutation
                      .mutateAsync(app.id)
                      .then(() => {
                        toast.success("Application deleted.")
                        router.replace("/developer/apps")
                      })
                      .catch((e) =>
                        toast.error(
                          e instanceof ApiClientError ? e.message : "Delete failed.",
                        ),
                      )
                  }
                >
                  Delete permanently
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardFooter>
      </Card>
    </div>
  )
}

export default function ApplicationConsolePage() {
  const params = useParams<{ appId: string }>()
  const appId = params.appId
  const appQuery = useDeveloperAppQuery(appId)
  const app = appQuery.data

  return (
    <WorkspaceShell
      section="Developer Platform"
      title={app ? app.name : "Application Console"}
      description={
        app
          ? `Environment: ${app.environment} · Slug: /${app.slug}`
          : "Manage API keys, allowed domains, redirect URLs, analytics, and event logs."
      }
    >
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href="/developer/apps">
            <ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
            All applications
          </Link>
        </Button>
      </div>

      {appQuery.isLoading || !app ? (
        <Skeleton className="h-80 w-full rounded-xl" />
      ) : (
        <Tabs defaultValue="keys">
          <TabsList className="flex-wrap">
            <TabsTrigger value="keys">
              <KeyRoundIcon className="mr-1.5 size-3.5" aria-hidden="true" />
              API Keys
            </TabsTrigger>
            <TabsTrigger value="integration">
              <BookOpenIcon className="mr-1.5 size-3.5" aria-hidden="true" />
              Integration
            </TabsTrigger>
            <TabsTrigger value="domains">
              <GlobeIcon className="mr-1.5 size-3.5" aria-hidden="true" />
              Domains &amp; Redirects
            </TabsTrigger>
            <TabsTrigger value="analytics">
              <BarChart3Icon className="mr-1.5 size-3.5" aria-hidden="true" />
              Analytics
            </TabsTrigger>
            <TabsTrigger value="events">
              <ActivityIcon className="mr-1.5 size-3.5" aria-hidden="true" />
              Event Logs
            </TabsTrigger>
            <TabsTrigger value="settings">
              <SettingsIcon className="mr-1.5 size-3.5" aria-hidden="true" />
              Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="keys" className="mt-4">
            <ApiKeysTab appId={app.id} />
          </TabsContent>
          <TabsContent value="integration" className="mt-4">
            <IntegrationGuideTab app={app} />
          </TabsContent>
          <TabsContent value="domains" className="mt-4">
            <DomainsRedirectsTab app={app} />
          </TabsContent>
          <TabsContent value="analytics" className="mt-4">
            <AnalyticsTab appId={app.id} />
          </TabsContent>
          <TabsContent value="events" className="mt-4">
            <EventLogsTab appId={app.id} />
          </TabsContent>
          <TabsContent value="settings" className="mt-4">
            <SettingsTab app={app} />
          </TabsContent>
        </Tabs>
      )}
    </WorkspaceShell>
  )
}
