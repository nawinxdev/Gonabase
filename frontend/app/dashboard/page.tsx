"use client"

import Link from "next/link"
import {
  ArrowRightIcon,
  Building2Icon,
  Code2Icon,
  ShieldCheckIcon,
  UserIcon,
} from "lucide-react"
import { WorkspaceShell } from "@/components/dashboard/workspace-shell"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export default function DashboardPage() {
  return (
    <WorkspaceShell
      section="Workspace"
      title="Home"
      description="Manage multi-tenant organizations, developer applications, and account security."
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="mb-1 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Building2Icon className="size-4" aria-hidden="true" />
            </div>
            <CardTitle className="text-base">Organizations</CardTitle>
            <CardDescription>
              Create tenant workspaces, invite teammates by email, customize role
              permissions, and review audit logs.
            </CardDescription>
          </CardHeader>
          <CardContent />
          <CardFooter className="border-t pt-4">
            <Button asChild variant="outline" className="w-full justify-between">
              <Link href="/org/settings">
                <span>Open organizations</span>
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardFooter>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="mb-1 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Code2Icon className="size-4" aria-hidden="true" />
            </div>
            <CardTitle className="text-base">Developer Platform</CardTitle>
            <CardDescription>
              Register client apps, issue publishable &amp; secret API keys, enforce
              allowed domains, and track API analytics.
            </CardDescription>
          </CardHeader>
          <CardContent />
          <CardFooter className="border-t pt-4">
            <Button asChild variant="outline" className="w-full justify-between">
              <Link href="/developer/apps">
                <span>Applications &amp; keys</span>
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardFooter>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="mb-1 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ShieldCheckIcon className="size-4" aria-hidden="true" />
            </div>
            <CardTitle className="text-base">Identity &amp; Security</CardTitle>
            <CardDescription>
              Update your profile, configure TOTP multi-factor authentication, and manage
              trusted devices &amp; sessions.
            </CardDescription>
          </CardHeader>
          <CardContent />
          <CardFooter className="flex gap-2 border-t pt-4">
            <Button asChild size="sm" className="flex-1">
              <Link href="/profile">
                <UserIcon data-icon="inline-start" aria-hidden="true" />
                Profile
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="flex-1">
              <Link href="/security">Security</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    </WorkspaceShell>
  )
}
