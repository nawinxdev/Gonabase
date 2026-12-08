"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  Building2Icon,
  CheckIcon,
  ChevronsUpDownIcon,
  MailIcon,
  PlusIcon,
} from "lucide-react"
import { ApiClientError } from "@/lib/api"
import {
  useActiveOrganization,
  useMyPendingInvitationsQuery,
  useSwitchOrganizationMutation,
} from "@/hooks/use-organization-queries"
import { CreateOrgDialog } from "@/components/organizations/create-org-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { Spinner } from "@/components/ui/spinner"

function getOrgMonogram(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
}

export function OrgSwitcher({ enabled }: { enabled: boolean }) {
  const [switcherOpen, setSwitcherOpen] = React.useState(false)
  const [createOpen, setCreateOpen] = React.useState(false)

  const { organizations, activeSummary, isLoading } = useActiveOrganization(enabled)
  const pendingInvitesQuery = useMyPendingInvitationsQuery(enabled)
  const switchMutation = useSwitchOrganizationMutation()

  const pendingCount = pendingInvitesQuery.data?.length ?? 0

  async function handleSwitch(orgId: string) {
    if (activeSummary?.organization.id === orgId) {
      setSwitcherOpen(false)
      return
    }
    try {
      const res = await switchMutation.mutateAsync(orgId)
      toast.success(`Switched to ${res.data.organization.name}.`)
      setSwitcherOpen(false)
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : "Failed to switch organization."
      toast.error(msg)
    }
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            size="lg"
            onClick={() => setSwitcherOpen(true)}
            tooltip={
              activeSummary
                ? `${activeSummary.organization.name} (${activeSummary.role})`
                : "Select or create organization"
            }
            aria-label="Switch organization"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-primary/10 text-xs font-semibold text-primary">
              {activeSummary ? (
                getOrgMonogram(activeSummary.organization.name)
              ) : (
                <Building2Icon className="size-4" aria-hidden="true" />
              )}
            </span>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-semibold">
                {isLoading
                  ? "Loading..."
                  : activeSummary
                    ? activeSummary.organization.name
                    : "No Organization"}
              </span>
              <span className="truncate text-xs text-muted-foreground capitalize">
                {activeSummary
                  ? `${activeSummary.role} · ${activeSummary.memberCount} ${
                      activeSummary.memberCount === 1 ? "member" : "members"
                    }`
                  : "Create or join a workspace"}
              </span>
            </div>
            <ChevronsUpDownIcon
              className="ml-auto size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>

      <Dialog open={switcherOpen} onOpenChange={setSwitcherOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Switch organization</DialogTitle>
            <DialogDescription>
              Choose an active tenant workspace or create a new one.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {organizations.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                You do not belong to any organization yet.
              </div>
            ) : (
              organizations.map((item) => {
                const isActive = item.organization.id === activeSummary?.organization.id
                return (
                  <button
                    key={item.organization.id}
                    type="button"
                    aria-current={isActive ? "true" : undefined}
                    onClick={() => void handleSwitch(item.organization.id)}
                    disabled={switchMutation.isPending}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-ring ${
                      isActive ? "border-primary/50 bg-accent/40" : "border-border"
                    }`}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-semibold text-primary">
                      {getOrgMonogram(item.organization.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {item.organization.name}
                        </span>
                        <Badge variant="secondary" className="capitalize text-[11px]">
                          {item.role}
                        </Badge>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        /{item.organization.slug} · {item.memberCount} member
                        {item.memberCount === 1 ? "" : "s"}
                      </p>
                    </div>
                    {switchMutation.isPending &&
                    switchMutation.variables === item.organization.id ? (
                      <Spinner className="size-4 shrink-0" />
                    ) : isActive ? (
                      <CheckIcon
                        className="size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                )
              })
            )}
          </div>

          {pendingCount > 0 && (
            <>
              <Separator />
              <Link
                href="/invitations/accept"
                onClick={() => setSwitcherOpen(false)}
                className="flex items-center justify-between rounded-lg border border-primary/25 bg-primary/5 px-3 py-2.5 text-sm transition-colors hover:bg-primary/10"
              >
                <span className="flex items-center gap-2 font-medium text-primary">
                  <MailIcon className="size-4" aria-hidden="true" />
                  Pending invitations
                </span>
                <Badge variant="default">{pendingCount}</Badge>
              </Link>
            </>
          )}

          <Separator />

          <Button
            type="button"
            variant="outline"
            className="w-full justify-start"
            onClick={() => {
              setSwitcherOpen(false)
              setCreateOpen(true)
            }}
          >
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            Create new organization
          </Button>
        </DialogContent>
      </Dialog>

      <CreateOrgDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  )
}
