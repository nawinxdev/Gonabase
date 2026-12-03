"use client"

import { SecurityMfaTab } from "@/components/dashboard/security-mfa-tab"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { useAuth } from "@/context/auth-context"

function SecurityPageContent() {
  const { user, isAuthenticated } = useAuth()
  if (!user) return null

  return <SecurityMfaTab user={user} enabled={isAuthenticated} />
}

export default function SecurityPage() {
  return (
    <WorkspaceShell
      section="Identity & Security"
      title="Security & MFA"
      description="Configure TOTP two-factor authentication, backup recovery codes, and 30-day trusted devices."
    >
      <SecurityPageContent />
    </WorkspaceShell>
  )
}
