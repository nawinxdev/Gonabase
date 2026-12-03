"use client"

import { useRouter } from "next/navigation"
import { DevicesTab } from "@/components/dashboard/devices-tab"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { useAuth } from "@/context/auth-context"

function DevicesPageContent() {
  const { isAuthenticated } = useAuth()
  const router = useRouter()

  return (
    <DevicesTab
      enabled={isAuthenticated}
      onSignedOut={() => router.replace("/login")}
    />
  )
}

export default function DevicesPage() {
  return (
    <WorkspaceShell
      section="Identity & Security"
      title="Active Devices"
      description="Inspect signed-in browsers and revoke individual or other active sessions."
    >
      <DevicesPageContent />
    </WorkspaceShell>
  )
}
