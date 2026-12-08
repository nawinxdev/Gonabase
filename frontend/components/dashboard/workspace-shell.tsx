"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  ActivityIcon,
  Building2Icon,
  CheckCircle2Icon,
  Code2Icon,
  DatabaseIcon,
  HistoryIcon,
  HomeIcon,
  KeyRoundIcon,
  LaptopIcon,
  LogOutIcon,
  MailIcon,
  ShieldCheckIcon,
  UserIcon,
  UsersIcon,
} from "lucide-react"
import { ProtectedRoute } from "@/components/auth/route-guards"
import { ThemeToggle } from "@/components/auth/theme-toggle"
import { OrgSwitcher } from "@/components/organizations/org-switcher"
import { useAuth } from "@/context/auth-context"
import { useLogoutMutation, useSessionsQuery } from "@/hooks/use-auth-queries"
import { useMyPendingInvitationsQuery } from "@/hooks/use-organization-queries"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Spinner } from "@/components/ui/spinner"

function getInitials(name: string | null, email: string): string {
  if (name && name.trim().length > 0) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("")
  }
  return email.slice(0, 2).toUpperCase()
}

interface WorkspaceShellProps {
  section: string
  title: string
  description: string
  children: React.ReactNode
}

function WorkspaceShellInner({
  section,
  title,
  description,
  children,
}: WorkspaceShellProps) {
  const { user, isAuthenticated } = useAuth()
  const pathname = usePathname()
  const router = useRouter()

  const sessionsQuery = useSessionsQuery(isAuthenticated)
  const pendingInvitesQuery = useMyPendingInvitationsQuery(isAuthenticated)
  const logoutMutation = useLogoutMutation()

  async function handleSignOut() {
    try {
      await logoutMutation.mutateAsync()
      toast.success("Signed out.")
      router.replace("/login")
    } catch {
      toast.error("Sign out encountered an error.")
    }
  }

  if (!user) return null

  const activeSessionsCount = sessionsQuery.data?.length ?? 0
  const pendingInvitesCount = pendingInvitesQuery.data?.length ?? 0

  const orgNavItems = [
    {
      title: "Overview & Settings",
      href: "/org/settings",
      icon: Building2Icon,
      isActive: pathname === "/org/settings",
    },
    {
      title: "Members & Invites",
      href: "/org/members",
      icon: UsersIcon,
      isActive: pathname === "/org/members",
    },
    {
      title: "Permissions",
      href: "/org/permissions",
      icon: KeyRoundIcon,
      isActive: pathname === "/org/permissions",
    },
    {
      title: "Activity History",
      href: "/org/activity",
      icon: ActivityIcon,
      isActive: pathname === "/org/activity",
    },
    {
      title: "My Invitations",
      href: "/invitations/accept",
      icon: MailIcon,
      isActive: pathname === "/invitations/accept",
      badge: pendingInvitesCount > 0 ? pendingInvitesCount : undefined,
    },
  ]

  const identityNavItems = [
    {
      title: "Profile",
      href: "/profile",
      icon: UserIcon,
      isActive: pathname === "/profile",
    },
    {
      title: "Security & MFA",
      href: "/security",
      icon: ShieldCheckIcon,
      isActive: pathname === "/security",
    },
    {
      title: "Active Devices",
      href: "/devices",
      icon: LaptopIcon,
      isActive: pathname === "/devices",
      badge: sessionsQuery.isLoading ? undefined : activeSessionsCount,
    },
    {
      title: "Login History",
      href: "/history",
      icon: HistoryIcon,
      isActive: pathname === "/history",
    },
  ]

  return (
    <SidebarProvider>
      <Sidebar variant="inset" collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild tooltip="GoNaBase Home">
                <Link href="/dashboard" aria-label="GoNaBase Home">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <DatabaseIcon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">GoNaBase</span>
                    <span className="truncate text-xs text-muted-foreground">
                      Identity Platform
                    </span>
                  </div>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <Separator className="my-1 group-data-[collapsible=icon]:hidden" />
          <OrgSwitcher enabled={isAuthenticated} />
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={pathname === "/dashboard"} tooltip="Home">
                    <Link href="/dashboard" aria-label="Home">
                      <HomeIcon />
                      <span>Home</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>Organization</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {orgNavItems.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={item.isActive}
                      tooltip={item.title}
                    >
                      <Link href={item.href} aria-label={item.title}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                    {item.badge !== undefined && item.badge > 0 && (
                      <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>Identity &amp; Security</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {identityNavItems.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={item.isActive}
                      tooltip={item.title}
                    >
                      <Link href={item.href} aria-label={item.title}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                    {item.badge !== undefined && item.badge > 0 && (
                      <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>Developer Platform</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname.startsWith("/developer")}
                    tooltip="Applications & Keys"
                  >
                    <Link href="/developer/apps" aria-label="Applications & Keys">
                      <Code2Icon />
                      <span>Applications &amp; Keys</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {user.role === "admin" && (
            <SidebarGroup>
              <SidebarGroupLabel>Administration</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname === "/admin/users"}
                      tooltip="User Directory"
                    >
                      <Link href="/admin/users" aria-label="User Directory">
                        <UsersIcon />
                        <span>User Directory</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild tooltip={user.name || user.email}>
                <Link href="/profile" aria-label={user.name || user.email}>
                  <Avatar className="size-8 shrink-0">
                    {user.avatarUrl && (
                      <AvatarImage src={user.avatarUrl} alt={user.name || user.email} />
                    )}
                    <AvatarFallback className="bg-accent text-xs font-medium text-accent-foreground">
                      {getInitials(user.name, user.email)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-xs leading-tight">
                    <span className="truncate font-medium">
                      {user.name || user.email}
                    </span>
                    <span className="truncate text-muted-foreground">{user.email}</span>
                  </div>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <SidebarTrigger className="-ml-1 shrink-0" />
            <Separator orientation="vertical" className="h-4 shrink-0" />
            <Breadcrumb className="min-w-0">
              <BreadcrumbList className="flex-nowrap">
                <BreadcrumbItem className="hidden shrink-0 sm:inline-flex">
                  <BreadcrumbLink asChild>
                    <Link
                      href={
                        section === "Developer Platform"
                          ? "/developer/apps"
                          : section === "Administration"
                            ? "/admin/users"
                            : section === "Organization"
                              ? "/org/members"
                              : section === "Identity & Security"
                                ? "/profile"
                                : "/dashboard"
                      }
                    >
                      {section}
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden shrink-0 sm:inline-flex" />
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage className="truncate">{title}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {user.role === "admin" && (
              <Badge variant="default" className="hidden sm:inline-flex">
                Admin
              </Badge>
            )}
            <Badge
              variant={user.emailVerified ? "secondary" : "destructive"}
              className="hidden md:inline-flex"
            >
              <CheckCircle2Icon data-icon="inline-start" aria-hidden="true" />
              {user.emailVerified ? "Verified" : "Unverified"}
            </Badge>
            <ThemeToggle />
            <Button
              variant="outline"
              size="sm"
              aria-label="Sign out"
              onClick={() => void handleSignOut()}
              disabled={logoutMutation.isPending}
            >
              {logoutMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <LogOutIcon data-icon="inline-start" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {logoutMutation.isPending ? "Signing out..." : "Sign out"}
              </span>
            </Button>
          </div>
        </header>

        <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>

          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

export function WorkspaceShell(props: WorkspaceShellProps) {
  return (
    <ProtectedRoute>
      <WorkspaceShellInner {...props} />
    </ProtectedRoute>
  )
}
