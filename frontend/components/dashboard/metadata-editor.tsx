"use client"

import * as React from "react"
import { PlusIcon, Trash2Icon } from "lucide-react"
import type { MetadataMap, MetadataValue } from "@/types/auth"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export interface MetadataEntry {
  key: string
  value: string
}

export function metadataMapToEntries(map: MetadataMap | undefined): MetadataEntry[] {
  if (!map) return []
  return Object.entries(map).map(([key, val]) => ({
    key,
    value: val === null ? "" : String(val),
  }))
}

function parseMetadataValue(raw: string): MetadataValue {
  const trimmed = raw.trim()
  if (trimmed === "true") return true
  if (trimmed === "false") return false
  if (trimmed !== "" && !Number.isNaN(Number(trimmed)) && /^-?\d+(\.\d+)?$/.test(trimmed)) {
    return Number(trimmed)
  }
  return raw
}

export function entriesToMetadataMap(entries: MetadataEntry[]): MetadataMap {
  const out: MetadataMap = {}
  for (const entry of entries) {
    const k = entry.key.trim()
    if (!k) continue
    out[k] = parseMetadataValue(entry.value)
  }
  return out
}

interface MetadataEditorProps {
  title: string
  description?: string
  badgeLabel?: string
  entries: MetadataEntry[]
  onChange: (entries: MetadataEntry[]) => void
  disabled?: boolean
}

export function MetadataEditor({
  title,
  description,
  badgeLabel,
  entries,
  onChange,
  disabled,
}: MetadataEditorProps) {
  function handleAddRow() {
    onChange([...entries, { key: "", value: "" }])
  }

  function handleUpdateRow(index: number, field: "key" | "value", next: string) {
    const copy = entries.map((item, idx) =>
      idx === index ? { ...item, [field]: next } : item,
    )
    onChange(copy)
  }

  function handleRemoveRow(index: number) {
    onChange(entries.filter((_, idx) => idx !== index))
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{title}</span>
            {badgeLabel && <Badge variant="outline">{badgeLabel}</Badge>}
          </div>
          {description && (
            <span className="text-xs text-muted-foreground">{description}</span>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddRow}
          disabled={disabled || entries.length >= 30}
        >
          <PlusIcon data-icon="inline-start" />
          Add field
        </Button>
      </div>

      {entries.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
          No metadata fields set.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {entries.map((entry, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
              <Input
                placeholder="key (e.g. team)"
                className="font-mono text-xs"
                value={entry.key}
                onChange={(e) => handleUpdateRow(idx, "key", e.target.value)}
                disabled={disabled}
                aria-label={`Metadata key ${idx + 1}`}
              />
              <Input
                placeholder="value"
                className="text-xs"
                value={entry.value}
                onChange={(e) => handleUpdateRow(idx, "value", e.target.value)}
                disabled={disabled}
                aria-label={`Metadata value ${idx + 1}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => handleRemoveRow(idx)}
                disabled={disabled}
                aria-label={`Remove metadata row ${idx + 1}`}
              >
                <Trash2Icon />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
