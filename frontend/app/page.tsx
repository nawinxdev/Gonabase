"use client"

import Link from "next/link"
import { DatabaseIcon, ShieldCheckIcon, UserIcon } from "lucide-react"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"

export default function HomePage() {
  return (
    <WorkspaceShell
      section="Workspace"
      title="Home"
      description="Select a module from the sidebar to manage identity, security, or users."
    >
      <Empty className="min-h-[360px] border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <DatabaseIcon />
          </EmptyMedia>
          <EmptyTitle>Welcome to GoNaBase</EmptyTitle>
          <EmptyDescription>
            Your workspace is ready. Use the sidebar to manage your profile,
            two-factor security, active devices, or login history.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button asChild size="sm">
              <Link href="/profile">
                <UserIcon data-icon="inline-start" />
                Open Profile
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/security">
                <ShieldCheckIcon data-icon="inline-start" />
                Security &amp; MFA
              </Link>
            </Button>
          </div>
        </EmptyContent>
      </Empty>
    </WorkspaceShell>
  )
}
