"use client"

import * as React from "react"
import Link from "next/link"
import { Building2Icon, MailIcon, PlusIcon } from "lucide-react"
import { CreateOrgDialog } from "@/components/organizations/create-org-dialog"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"

export function NoOrgEmptyState() {
  const [createOpen, setCreateOpen] = React.useState(false)

  return (
    <>
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Building2Icon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>No active organization</EmptyTitle>
          <EmptyDescription>
            Create an organization to manage members, role permissions, and tenant audit
            history, or check your pending invitations.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row flex-wrap justify-center gap-2">
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            Create organization
          </Button>
          <Button variant="outline" asChild>
            <Link href="/invitations/accept">
              <MailIcon data-icon="inline-start" aria-hidden="true" />
              View invitations
            </Link>
          </Button>
        </EmptyContent>
      </Empty>

      <CreateOrgDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  )
}
