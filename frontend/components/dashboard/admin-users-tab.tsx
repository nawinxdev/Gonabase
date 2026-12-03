"use client"

import * as React from "react"
import { toast } from "sonner"
import {
  BanIcon,
  CheckCircle2Icon,
  RefreshCwIcon,
  SearchIcon,
  Settings2Icon,
  ShieldCheckIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"
import { formatDateTime } from "@/components/dashboard/format"
import {
  entriesToMetadataMap,
  MetadataEditor,
  metadataMapToEntries,
  type MetadataEntry,
} from "@/components/dashboard/metadata-editor"
import {
  useAdminDeleteUserMutation,
  useAdminSuspendUserMutation,
  useAdminUnsuspendUserMutation,
  useAdminUpdateUserMutation,
  useAdminUsersQuery,
} from "@/hooks/use-auth-queries"
import { ApiClientError } from "@/lib/api"
import type { AdminUser, UserRole, UserStatus } from "@/types/auth"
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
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
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

interface AdminUsersTabProps {
  enabled: boolean
  currentAdminId: string
}

export function AdminUsersTab({ enabled, currentAdminId }: AdminUsersTabProps) {
  const [searchInput, setSearchInput] = React.useState("")
  const [debouncedSearch, setDebouncedSearch] = React.useState("")
  const [roleFilter, setRoleFilter] = React.useState<"all" | UserRole>("all")
  const [statusFilter, setStatusFilter] = React.useState<"all" | UserStatus>("all")
  const [verifiedFilter, setVerifiedFilter] = React.useState<"all" | "true" | "false">(
    "all",
  )
  const [mfaFilter, setMfaFilter] = React.useState<"all" | "true" | "false">("all")
  const [sort, setSort] = React.useState<"newest" | "oldest" | "email">("newest")
  const [page, setPage] = React.useState(1)

  const [selectedUser, setSelectedUser] = React.useState<AdminUser | null>(null)
  const [editName, setEditName] = React.useState("")
  const [editRole, setEditRole] = React.useState<UserRole>("user")
  const [publicMeta, setPublicMeta] = React.useState<MetadataEntry[]>([])
  const [privateMeta, setPrivateMeta] = React.useState<MetadataEntry[]>([])
  const [suspendReason, setSuspendReason] = React.useState("")

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  const usersQuery = useAdminUsersQuery(enabled, {
    search: debouncedSearch || undefined,
    role: roleFilter === "all" ? undefined : roleFilter,
    status: statusFilter === "all" ? undefined : statusFilter,
    verified:
      verifiedFilter === "all" ? undefined : verifiedFilter === "true",
    mfa: mfaFilter === "all" ? undefined : mfaFilter === "true",
    sort,
    page,
  })

  const updateUserMutation = useAdminUpdateUserMutation()
  const suspendMutation = useAdminSuspendUserMutation()
  const unsuspendMutation = useAdminUnsuspendUserMutation()
  const deleteMutation = useAdminDeleteUserMutation()

  function openInspector(target: AdminUser) {
    setSelectedUser(target)
    setEditName(target.name ?? "")
    setEditRole(target.role)
    setPublicMeta(metadataMapToEntries(target.publicMetadata))
    setPrivateMeta(metadataMapToEntries(target.privateMetadata))
    setSuspendReason(target.suspendedReason ?? "")
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedUser) return

    try {
      const res = await updateUserMutation.mutateAsync({
        userId: selectedUser.id,
        payload: {
          name: editName.trim() || null,
          role: editRole,
          publicMetadata: entriesToMetadataMap(publicMeta),
          privateMetadata: entriesToMetadataMap(privateMeta),
        },
      })
      setSelectedUser(res.data.user)
      toast.success("User updated.")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not update user."
      toast.error(message)
    }
  }

  async function handleSuspendToggle() {
    if (!selectedUser) return
    try {
      if (selectedUser.status === "suspended") {
        const res = await unsuspendMutation.mutateAsync(selectedUser.id)
        setSelectedUser(res.data.user)
        toast.success("User account reactivated.")
      } else {
        if (suspendReason.trim().length < 3) {
          toast.error("Enter a brief reason for suspension.")
          return
        }
        const res = await suspendMutation.mutateAsync({
          userId: selectedUser.id,
          reason: suspendReason.trim(),
        })
        setSelectedUser(res.data.user)
        toast.success("User suspended and active sessions revoked.")
      }
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Action failed."
      toast.error(message)
    }
  }

  async function handleDeleteUser() {
    if (!selectedUser) return
    try {
      await deleteMutation.mutateAsync(selectedUser.id)
      setSelectedUser(null)
      toast.success("User account deleted.")
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not delete user."
      toast.error(message)
    }
  }

  const data = usersQuery.data
  const stats = data?.stats
  const items = data?.items ?? []

  return (
    <div className="flex flex-col gap-5">
      {/* Compact Stats Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card size="sm">
          <CardHeader>
            <CardDescription>Total users</CardDescription>
            <CardTitle className="text-2xl">
              {stats ? stats.totalUsers : "—"}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>Active</CardDescription>
            <CardTitle className="text-2xl">
              {stats ? stats.activeUsers : "—"}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>Suspended</CardDescription>
            <CardTitle className="text-2xl">
              {stats ? stats.suspendedUsers : "—"}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>MFA enabled</CardDescription>
            <CardTitle className="text-2xl">
              {stats ? stats.mfaEnabledUsers : "—"}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Directory Table */}
      <Card>
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <CardTitle>User directory</CardTitle>
              <CardDescription>
                Search users, manage roles, edit public &amp; private metadata, or
                suspend accounts.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void usersQuery.refetch()}
              disabled={usersQuery.isFetching}
            >
              <RefreshCwIcon data-icon="inline-start" />
              Refresh
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_130px_135px_145px_135px_130px]">
            <InputGroup>
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Search by name or email..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search users"
              />
            </InputGroup>

            <Select
              value={roleFilter}
              onValueChange={(v) => {
                setRoleFilter(v as "all" | UserRole)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-full" aria-label="Filter by role">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value="user">Members</SelectItem>
                  <SelectItem value="admin">Admins</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v as "all" | UserStatus)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-full" aria-label="Filter by status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={verifiedFilter}
              onValueChange={(v) => {
                setVerifiedFilter(v as "all" | "true" | "false")
                setPage(1)
              }}
            >
              <SelectTrigger className="w-full" aria-label="Filter by verification">
                <SelectValue placeholder="Verification" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">All emails</SelectItem>
                  <SelectItem value="true">Verified</SelectItem>
                  <SelectItem value="false">Unverified</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={mfaFilter}
              onValueChange={(v) => {
                setMfaFilter(v as "all" | "true" | "false")
                setPage(1)
              }}
            >
              <SelectTrigger className="w-full" aria-label="Filter by MFA">
                <SelectValue placeholder="MFA" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">All MFA</SelectItem>
                  <SelectItem value="true">MFA On</SelectItem>
                  <SelectItem value="false">MFA Off</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={sort}
              onValueChange={(v) => setSort(v as "newest" | "oldest" | "email")}
            >
              <SelectTrigger className="w-full" aria-label="Sort users">
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="newest">Newest</SelectItem>
                  <SelectItem value="oldest">Oldest</SelectItem>
                  <SelectItem value="email">Email A–Z</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {usersQuery.isLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : items.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <UsersIcon />
                </EmptyMedia>
                <EmptyTitle>No matching users</EmptyTitle>
                <EmptyDescription>
                  Adjust your search query or filters to find users.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>MFA</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8">
                          {u.avatarUrl && (
                            <AvatarImage src={u.avatarUrl} alt={u.name || u.email} />
                          )}
                          <AvatarFallback className="text-xs">
                            {(u.name || u.email).slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {u.name || "Unnamed user"}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {u.email}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.role === "admin" ? "default" : "outline"}>
                        {u.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={u.status === "suspended" ? "destructive" : "secondary"}
                      >
                        {u.status === "suspended" ? (
                          <BanIcon data-icon="inline-start" />
                        ) : (
                          <CheckCircle2Icon data-icon="inline-start" />
                        )}
                        {u.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.mfaEnabled ? "secondary" : "outline"}>
                        {u.mfaEnabled && <ShieldCheckIcon data-icon="inline-start" />}
                        {u.mfaEnabled ? "On" : "Off"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDateTime(u.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openInspector(u)}
                      >
                        <Settings2Icon data-icon="inline-start" />
                        Manage
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>

        {data && data.totalPages > 1 && (
          <CardFooter className="flex items-center justify-between border-t pt-4">
            <span className="text-xs text-muted-foreground">
              Page {data.page} of {data.totalPages} ({data.total} users)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </CardFooter>
        )}
      </Card>

      {/* Admin User Inspector Dialog */}
      <Dialog
        open={Boolean(selectedUser)}
        onOpenChange={(open) => {
          if (!open) setSelectedUser(null)
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Manage user</DialogTitle>
            <DialogDescription>
              {selectedUser?.email} ·{" "}
              <code className="font-mono text-xs">{selectedUser?.id}</code>
            </DialogDescription>
          </DialogHeader>

          {selectedUser && (
            <div className="flex flex-col gap-5">
              <form onSubmit={handleSaveUser} className="flex flex-col gap-5">
                <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="admin-edit-name">Display name</FieldLabel>
                    <Input
                      id="admin-edit-name"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="admin-edit-role">Role</FieldLabel>
                    <Select
                      value={editRole}
                      onValueChange={(v) => setEditRole(v as UserRole)}
                      disabled={selectedUser.id === currentAdminId}
                    >
                      <SelectTrigger id="admin-edit-role" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="user">Member (user)</SelectItem>
                          <SelectItem value="admin">Administrator (admin)</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </FieldGroup>

                <Separator />

                <MetadataEditor
                  title="Public metadata"
                  description="Readable by the user and frontend clients."
                  badgeLabel="Public"
                  entries={publicMeta}
                  onChange={setPublicMeta}
                  disabled={updateUserMutation.isPending}
                />

                <Separator />

                <MetadataEditor
                  title="Private metadata"
                  description="Server & admin-only attributes. Never exposed on /users/me."
                  badgeLabel="Private · Admin only"
                  entries={privateMeta}
                  onChange={setPrivateMeta}
                  disabled={updateUserMutation.isPending}
                />

                <DialogFooter>
                  <Button type="submit" disabled={updateUserMutation.isPending}>
                    {updateUserMutation.isPending && (
                      <Spinner data-icon="inline-start" />
                    )}
                    Save user changes
                  </Button>
                </DialogFooter>
              </form>

              {selectedUser.id !== currentAdminId && (
                <>
                  <Separator />

                  <div className="flex flex-col gap-4 rounded-lg border border-destructive/30 p-4">
                    <div className="flex flex-col gap-2">
                      <span className="text-sm font-medium">
                        {selectedUser.status === "suspended"
                          ? "Account is suspended"
                          : "Suspend account"}
                      </span>

                      {selectedUser.status === "active" && (
                        <Input
                          placeholder="Reason for suspension (required)"
                          value={suspendReason}
                          onChange={(e) => setSuspendReason(e.target.value)}
                        />
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Button
                          type="button"
                          variant={
                            selectedUser.status === "suspended"
                              ? "outline"
                              : "destructive"
                          }
                          size="sm"
                          disabled={
                            suspendMutation.isPending || unsuspendMutation.isPending
                          }
                          onClick={() => void handleSuspendToggle()}
                        >
                          {(suspendMutation.isPending ||
                            unsuspendMutation.isPending) && (
                            <Spinner data-icon="inline-start" />
                          )}
                          {selectedUser.status === "suspended"
                            ? "Reactivate account"
                            : "Suspend & revoke sessions"}
                        </Button>

                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              disabled={deleteMutation.isPending}
                            >
                              <Trash2Icon data-icon="inline-start" />
                              Delete user
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete {selectedUser.email}?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Permanently deletes this user and all associated sessions
                                and tokens.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => void handleDeleteUser()}>
                                Delete permanently
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
