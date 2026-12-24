import { Button, Hint, Input, Label, Text } from "@openmers/ui"
import { useQueries, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { toApiError } from "../lib/apiError"
import { useShopLanguages } from "../lib/languages"
import { type NamedRecord, type RecordType, recordName, searchRecords } from "../lib/recordLookup"
import { m } from "../paraglide/messages.js"

/** Records a rule is limited to, found by name; `value` is their public ids, comma separated. */
export function RecordListField({
  id,
  label,
  type,
  value,
  disabled,
  single = false,
  onChange,
}: {
  id: string
  /** Missing when the caller shows its own label for `id`. */
  label?: string
  type: RecordType
  value: string
  disabled: boolean
  /** Takes one record: a new choice replaces the old one. */
  single?: boolean
  onChange: (value: string) => void
}) {
  const [q, setQ] = useState("")
  const [picked, setPicked] = useState<NamedRecord[]>([])
  const languages = useShopLanguages()
  const ids = value.split(",").flatMap((part) => part.trim() || [])
  const names = useQueries({
    queries: ids.map((publicId) => ({
      queryKey: ["record-name", type, publicId, languages],
      queryFn: async () => (await recordName(type, publicId, languages)) ?? publicId,
      enabled: !picked.some((record) => record.id === publicId),
      retry: false,
    })),
  })
  const found = useQuery({
    queryKey: ["record-search", type, q.trim()],
    queryFn: () => searchRecords(type, q),
    enabled: !disabled && q.trim() !== "",
  })
  const results = found.data?.filter((record) => !ids.includes(record.id))

  return (
    <div className="flex flex-col gap-1">
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      {ids.map((publicId, index) => {
        const name =
          picked.find((record) => record.id === publicId)?.name ?? names[index]?.data ?? publicId
        return (
          <div key={publicId} className="flex items-center justify-between gap-2">
            <Text size="small" className="min-w-0 break-words">
              {name}
            </Text>
            {disabled ? null : (
              <Button
                type="button"
                size="small"
                variant="transparent"
                aria-label={m.remove({ name })}
                onClick={() => onChange(ids.filter((item) => item !== publicId).join(", "))}
              >
                {m.remove_2()}
              </Button>
            )}
          </div>
        )
      })}
      <Input
        id={id}
        type="search"
        value={q}
        placeholder={m.search_by_name()}
        disabled={disabled}
        onChange={(event) => setQ(event.target.value)}
      />
      {found.error ? <Hint variant="error">{toApiError(found.error).message}</Hint> : null}
      {results?.map((record) => (
        <Button
          key={record.id}
          type="button"
          size="small"
          variant="transparent"
          className="justify-start"
          onClick={() => {
            setPicked([...picked, record])
            onChange(single ? record.id : [...ids, record.id].join(", "))
            setQ("")
          }}
        >
          {record.name || record.id}
        </Button>
      ))}
      {results?.length === 0 ? <Hint>{m.nothing_found()}</Hint> : null}
    </div>
  )
}
