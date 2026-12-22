import { Button, Hint, Input, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { toApiError } from "../../lib/apiError"
import { useShopLanguages } from "../../lib/languages"
import { type NamedRecord, recordName, searchRecords } from "../../lib/recordLookup"
import type { MenuTargetType } from "./menuTypes"

/** The record a menu item opens, found by name. */
export function MenuRecordPicker({
  id,
  type,
  target,
  invalid,
  disabled,
  onPick,
}: {
  id: string
  type: Exclude<MenuTargetType, "url">
  target: string
  invalid: true | undefined
  disabled: boolean
  /** An empty id clears the choice. */
  onPick: (record: NamedRecord) => void
}) {
  const [q, setQ] = useState("")
  const languages = useShopLanguages()
  const chosen = useQuery({
    queryKey: ["record-name", type, target, languages],
    queryFn: async () => (await recordName(type, target, languages)) ?? target,
    enabled: target !== "",
    retry: false,
  })
  const found = useQuery({
    queryKey: ["record-search", type, q.trim()],
    queryFn: () => searchRecords(type, q),
    enabled: target === "" && !disabled,
  })

  if (target !== "") {
    return (
      <div className="flex items-center justify-between gap-2">
        {/* a deleted or unreadable record still shows what the item points to */}
        <Text size="small" className="min-w-0 break-words">
          {chosen.data ?? target}
        </Text>
        {disabled ? null : (
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={() => onPick({ id: "", name: "" })}
          >
            Change
          </Button>
        )}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1">
      <Input
        id={id}
        type="search"
        value={q}
        placeholder={`Search ${type}s by name`}
        disabled={disabled}
        aria-invalid={invalid}
        onChange={(event) => setQ(event.target.value)}
      />
      {found.error ? <Hint variant="error">{toApiError(found.error).message}</Hint> : null}
      {found.data?.map((record) => (
        <Button
          key={record.id}
          type="button"
          size="small"
          variant="transparent"
          className="justify-start"
          onClick={() => onPick(record)}
        >
          {record.name || record.id}
        </Button>
      ))}
      {found.data?.length === 0 ? <Hint>Nothing found.</Hint> : null}
    </div>
  )
}
