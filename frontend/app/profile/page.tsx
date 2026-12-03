"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { AccountTab } from "@/components/dashboard/account-tab"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { useAuth } from "@/context/auth-context"
import { useLogoutMutation } from "@/hooks/use-auth-queries"

function ProfilePageContent() {
  const { user, sessionId } = useAuth()
  const router = useRouter()
  const logoutMutation = useLogoutMutation()

  async function handleSessionInvalidated() {
    await logoutMutation.mutateAsync()
    router.replace("/login")
  }

  if (!user) return null

  return (
    <AccountTab
      user={user}
      sessionId={sessionId}
      onSessionInvalidated={handleSessionInvalidated}
      onAccountDeleted={() => router.replace("/login")}
    />
  )
}

export default function ProfilePage() {
  return (
    <WorkspaceShell
      section="Identity & Security"
      title="Profile"
      description="Manage your avatar, contact details, email address, sign-in methods, and public metadata."
    >
      <ProfilePageContent />
    </WorkspaceShell>
  )
}
