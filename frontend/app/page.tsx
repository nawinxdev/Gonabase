"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { DatabaseIcon, LogOutIcon } from "lucide-react"
import { ProtectedRoute } from "@/components/auth/route-guards"
import { ThemeToggle } from "@/components/auth/theme-toggle"
import { AccountTab } from "@/components/dashboard/account-tab"
import { DevicesTab } from "@/components/dashboard/devices-tab"
import { LoginHistoryTab } from "@/components/dashboard/login-history-tab"
import { SecurityMfaTab } from "@/components/dashboard/security-mfa-tab"
import { useAuth } from "@/context/auth-context"
import { useLogoutMutation, useSessionsQuery } from "@/hooks/use-auth-queries"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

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

function DashboardContent() {
  const { user, sessionId, isAuthenticated } = useAuth()
  const router = useRouter()

  const [activeTab, setActiveTab] = React.useState("account")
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

  async function handleSessionInvalidated() {
    await logoutMutation.mutateAsync()
    router.replace("/login")
  }

  if (!user) return null

  const sessions = sessionsQuery.data ?? []

  return (
    <div className="min-h-svh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <DatabaseIcon className="size-4" aria-hidden="true" />
            </span>
            <span className="text-base font-semibold tracking-tight">GoNaBase</span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2.5 sm:flex">
              <Avatar className="size-8">
                <AvatarFallback className="bg-accent text-xs font-medium text-accent-foreground">
                  {getInitials(user.name, user.email)}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col">
                <span className="max-w-44 truncate text-sm font-medium leading-none">
                  {user.name || user.email}
                </span>
                <span className="max-w-44 truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
              </div>
            </div>

            <ThemeToggle />

            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleSignOut()}
              disabled={logoutMutation.isPending}
            >
              {logoutMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <LogOutIcon data-icon="inline-start" />
              )}
              {logoutMutation.isPending ? "Signing out..." : "Sign out"}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Account &amp; Security</h1>
          <p className="text-sm text-muted-foreground">
            Manage sign-in providers, TOTP two-factor authentication, active devices, and
            audit history.
          </p>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="flex flex-col gap-5"
        >
          <TabsList className="w-fit flex-wrap">
            <TabsTrigger value="account">Account</TabsTrigger>
            <TabsTrigger value="mfa">Security &amp; MFA</TabsTrigger>
            <TabsTrigger value="devices">
              Active Devices ({sessionsQuery.isLoading ? "…" : sessions.length})
            </TabsTrigger>
            <TabsTrigger value="history">Login History</TabsTrigger>
          </TabsList>

          <TabsContent value="account">
            <AccountTab
              user={user}
              sessionId={sessionId}
              onSessionInvalidated={handleSessionInvalidated}
            />
          </TabsContent>

          <TabsContent value="mfa">
            <SecurityMfaTab
              user={user}
              enabled={isAuthenticated && activeTab === "mfa"}
            />
          </TabsContent>

          <TabsContent value="devices">
            <DevicesTab
              enabled={isAuthenticated}
              onSignedOut={() => router.replace("/login")}
            />
          </TabsContent>

          <TabsContent value="history">
            <LoginHistoryTab
              enabled={isAuthenticated && activeTab === "history"}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}

export default function HomePage() {
  return (
    <ProtectedRoute>
      <DashboardContent />
    </ProtectedRoute>
  )
}
