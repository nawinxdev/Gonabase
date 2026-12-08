"use client"

import * as React from "react"
import { toast } from "sonner"
import { MailPlusIcon } from "lucide-react"
import { ApiClientError } from "@/lib/api"
import { useInviteMemberMutation } from "@/hooks/use-organization-queries"
import type { ConfigurableOrgRole } from "@/types/auth"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"

interface InviteMemberDialogProps {
  orgId: string
  orgName: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function InviteMemberDialog({
  orgId,
  orgName,
  open,
  onOpenChange,
}: InviteMemberDialogProps) {
  const [email, setEmail] = React.useState("")
  const [role, setRole] = React.useState<ConfigurableOrgRole>("member")
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const inviteMutation = useInviteMemberMutation(orgId)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMessage(null)
    if (!email.trim()) {
      setErrorMessage("Email address is required.")
      return
    }

    try {
      await inviteMutation.mutateAsync({
        email: email.trim(),
        role,
      })
      toast.success(`Invitation sent to ${email.trim()}.`)
      setEmail("")
      setRole("member")
      setErrorMessage(null)
      onOpenChange(false)
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : "Failed to send invitation."
      setErrorMessage(msg)
      toast.error(msg)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setErrorMessage(null)
        onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MailPlusIcon className="size-4 text-primary" aria-hidden="true" />
            Invite member to {orgName}
          </DialogTitle>
          <DialogDescription>
            Send a single-use email invitation. The recipient must sign in with the invited
            email address to accept.
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {errorMessage}
            </div>
          )}
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="invite-email">Email address</FieldLabel>
              <Input
                id="invite-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teammate@company.com"
                required
                autoFocus
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="invite-role">Role</FieldLabel>
              <Select
                value={role}
                onValueChange={(v) => setRole(v as ConfigurableOrgRole)}
              >
                <SelectTrigger id="invite-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="member">Member</SelectItem>
                  <SelectItem value="viewer">Viewer</SelectItem>
                </SelectContent>
              </Select>
              <FieldDescription>
                {role === "admin" &&
                  "Can manage organization settings, members, and invitations."}
                {role === "member" &&
                  "Standard workspace access based on organization role permissions."}
                {role === "viewer" && "Read-only access to organization details and members."}
              </FieldDescription>
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={inviteMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={inviteMutation.isPending}>
              {inviteMutation.isPending && <Spinner data-icon="inline-start" />}
              Send invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
