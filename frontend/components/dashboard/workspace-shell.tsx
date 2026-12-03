"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  CheckCircle2Icon,
  DatabaseIcon,
  HistoryIcon,
  LaptopIcon,
  LogOutIcon,
  ShieldCheckIcon,
  UserIcon,
  UsersIcon,
} from "lucide-react"
import { ProtectedRoute } from "@/components/auth/route-guards"
import { ThemeToggle } from "@/components/auth/theme-toggle"
import { useAuth } from "@/context/auth-context"
import { useLogoutMutation, useSessionsQuery } from "@/hooks/use-auth-queries"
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

  const identityNavItems = [
    {
      title: "Profile",
      href: "/",
      icon: UserIcon,
      isActive: pathname === "/",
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
              <SidebarMenuButton size="lg" asChild tooltip="GoNaBase">
                <Link href="/">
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
        </SidebarHeader>

        <SidebarContent>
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
                      <Link href={item.href}>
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
                      <Link href="/admin/users">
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
              <div className="flex items-center gap-2.5 rounded-lg border bg-card p-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0">
                <Avatar className="size-8 shrink-0">
                  {user.avatarUrl && (
                    <AvatarImage src={user.avatarUrl} alt={user.name || user.email} />
                  )}
                  <AvatarFallback className="bg-accent text-xs font-medium text-accent-foreground">
                    {getInitials(user.name, user.email)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
                  <span className="truncate text-xs font-medium">
                    {user.name || user.email}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {user.email}
                  </span>
                </div>
              </div>
            </SidebarMenuItem>

            <SidebarMenuItem className="flex items-center gap-2 pt-1 group-data-[collapsible=icon]:flex-col">
              <div className="group-data-[collapsible=icon]:hidden">
                <ThemeToggle />
              </div>
              <Button
                variant="outline"
                size="sm"
                className="flex-1 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:p-0"
                onClick={() => void handleSignOut()}
                disabled={logoutMutation.isPending}
                aria-label="Sign out"
              >
                {logoutMutation.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <LogOutIcon data-icon="inline-start" />
                )}
                <span className="group-data-[collapsible=icon]:hidden">
                  {logoutMutation.isPending ? "Signing out..." : "Sign out"}
                </span>
              </Button>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="h-4" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <BreadcrumbLink asChild>
                    <Link href="/">{section}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:inline-flex" />
                <BreadcrumbItem>
                  <BreadcrumbPage>{title}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>

          <div className="flex items-center gap-2.5">
            {user.role === "admin" && (
              <Badge variant="default" className="hidden sm:inline-flex">
                Admin
              </Badge>
            )}
            <Badge
              variant={user.emailVerified ? "secondary" : "destructive"}
              className="hidden md:inline-flex"
            >
              <CheckCircle2Icon data-icon="inline-start" />
              {user.emailVerified ? "Verified" : "Unverified"}
            </Badge>
            <ThemeToggle />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleSignOut()}
              disabled={logoutMutation.isPending}
              className="hidden sm:inline-flex"
            >
              {logoutMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <LogOutIcon data-icon="inline-start" />
              )}
              Sign out
            </Button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>

          {children}
        </main>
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
