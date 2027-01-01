import { Label, Text } from "@openmers/ui"
import { useQueries } from "@tanstack/react-query"
import { useState } from "react"
import { useShopLanguages } from "../lib/languages"
import { type NamedRecord, type RecordType, readRecord, searchRecords } from "../lib/recordLookup"
import { m } from "../paraglide/messages.js"
import { RecordImage } from "./RecordImage"
import { RecordSearch } from "./RecordSearch"
import { RemoveButton } from "./RemoveButton"

/** Records a rule is limited to, found by name; `value` is their public ids, comma separated. */
export function RecordListField({
  id,
  label,
  type,
  value,
  disabled,
  single = false,
  max = Number.POSITIVE_INFINITY,
  exclude = [],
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
  /** So many can be chosen. */
  max?: number
  /** Ids that are never offered. */
  exclude?: readonly string[]
  onChange: (value: string) => void
}) {
  const [picked, setPicked] = useState<NamedRecord[]>([])
  const languages = useShopLanguages()
  const ids = value.split(",").flatMap((part) => part.trim() || [])
  const stored = useQueries({
    queries: ids.map((publicId) => ({
      queryKey: ["record", type, publicId, languages],
      queryFn: () => readRecord(type, publicId, languages),
      enabled: !picked.some((record) => record.id === publicId),
      retry: false,
    })),
  })

  return (
    <div className="flex flex-col gap-1">
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <RecordSearch
        id={id}
        kind={type}
        search={(text) => searchRecords(type, text)}
        chosen={[...ids, ...exclude]}
        placeholder={m.search_by_name()}
        disabled={disabled || ids.length >= max}
        onPick={(record) => {
          setPicked([...picked, record])
          onChange(single ? record.id : [...ids, record.id].join(", "))
        }}
      />
      {ids.map((publicId, index) => {
        const record = picked.find((item) => item.id === publicId) ?? stored[index]?.data
        const name = record?.name || publicId
        return (
          <div key={publicId} className="flex min-h-10 items-center gap-2">
            {type === "product" || type === "variant" ? (
              <RecordImage url={record?.image ?? null} />
            ) : null}
            <Text size="small" className="min-w-0 flex-1 break-words">
              {name}
            </Text>
            {disabled ? null : (
              <RemoveButton
                name={name}
                onClick={() => onChange(ids.filter((item) => item !== publicId).join(", "))}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
