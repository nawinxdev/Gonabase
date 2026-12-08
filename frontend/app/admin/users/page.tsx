"use client"

import Link from "next/link"
import { ShieldAlertIcon } from "lucide-react"
import { AdminUsersTab } from "@/components/dashboard/admin-users-tab"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { useAuth } from "@/context/auth-context"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"

function AdminUsersPageContent() {
  const { user, isAuthenticated } = useAuth()
  if (!user) return null

  if (user.role !== "admin") {
    return (
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ShieldAlertIcon />
          </EmptyMedia>
          <EmptyTitle>Administrator access required</EmptyTitle>
          <EmptyDescription>
            Your account does not have administrator permissions to view the user
            directory.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link href="/dashboard">Back to Workspace</Link>
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  return <AdminUsersTab enabled={isAuthenticated} currentAdminId={user.id} />
}

export default function AdminUsersPage() {
  return (
    <WorkspaceShell
      section="Administration"
      title="User Directory"
      description="Search users, inspect public & private metadata, manage roles, and suspend or delete accounts."
    >
      <AdminUsersPageContent />
    </WorkspaceShell>
  )
}
