"use client"

import { LoginHistoryTab } from "@/components/dashboard/login-history-tab"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { useAuth } from "@/context/auth-context"

function HistoryPageContent() {
  const { isAuthenticated } = useAuth()
  return <LoginHistoryTab enabled={isAuthenticated} />
}

export default function HistoryPage() {
  return (
    <WorkspaceShell
      section="Identity & Security"
      title="Login History"
      description="Review your recent sign-in attempts, MFA challenges, and provider connections."
    >
      <HistoryPageContent />
    </WorkspaceShell>
  )
}
