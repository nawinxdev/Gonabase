"use client"

import * as React from "react"
import { toast } from "sonner"
import { Building2Icon } from "lucide-react"
import { ApiClientError } from "@/lib/api"
import { useCreateOrganizationMutation } from "@/hooks/use-organization-queries"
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
import { Spinner } from "@/components/ui/spinner"

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
}

interface CreateOrgDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: () => void
}

export function CreateOrgDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateOrgDialogProps) {
  const [name, setName] = React.useState("")
  const [slug, setSlug] = React.useState("")
  const [slugEdited, setSlugEdited] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const createMutation = useCreateOrganizationMutation()

  function handleNameChange(nextName: string) {
    setErrorMessage(null)
    setName(nextName)
    if (!slugEdited) {
      setSlug(toSlug(nextName))
    }
  }

  function resetForm() {
    setName("")
    setSlug("")
    setSlugEdited(false)
    setErrorMessage(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMessage(null)
    if (name.trim().length < 2) {
      const msg = "Organization name must be at least 2 characters."
      setErrorMessage(msg)
      toast.error(msg)
      return
    }

    try {
      const res = await createMutation.mutateAsync({
        name: name.trim(),
        ...(slug.trim() ? { slug: slug.trim() } : {}),
      })
      toast.success(`Created ${res.data.organization.name}.`)
      resetForm()
      onOpenChange(false)
      onCreated?.()
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not create organization."
      setErrorMessage(msg)
      toast.error(msg)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetForm()
        onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2Icon className="size-4 text-primary" aria-hidden="true" />
            Create organization
          </DialogTitle>
          <DialogDescription>
            Create a new tenant workspace. You will be assigned as the organization owner.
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
              <FieldLabel htmlFor="create-org-name">Organization name</FieldLabel>
              <Input
                id="create-org-name"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Acme Corporation"
                required
                minLength={2}
                maxLength={100}
                autoFocus
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="create-org-slug">Workspace slug</FieldLabel>
              <Input
                id="create-org-slug"
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true)
                  setSlug(e.target.value.toLowerCase())
                }}
                placeholder="acme-corporation"
                pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
                maxLength={64}
              />
              <FieldDescription>
                Lowercase letters, numbers, and hyphens only.
              </FieldDescription>
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending && <Spinner data-icon="inline-start" />}
              Create organization
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
