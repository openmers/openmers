import { Button, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { RecordImage } from "../../components/RecordImage"
import { RecordSearch } from "../../components/RecordSearch"
import { useShopLanguages } from "../../lib/languages"
import { type NamedRecord, readRecord, searchRecords } from "../../lib/recordLookup"
import { m } from "../../paraglide/messages.js"
import type { MenuTargetType } from "./menuTypes"

const SEARCH: Record<Exclude<MenuTargetType, "url">, string> = {
  collection: m.search_collections_by_name(),
  product: m.search_products_by_name(),
  page: m.search_pages_by_name(),
  post: m.search_posts_by_name(),
}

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
  const languages = useShopLanguages()
  const chosen = useQuery({
    queryKey: ["record", type, target, languages],
    queryFn: () => readRecord(type, target, languages),
    enabled: target !== "",
    retry: false,
  })

  if (target !== "") {
    return (
      <div className="flex items-center justify-between gap-2">
        {type === "product" ? <RecordImage url={chosen.data?.image ?? null} /> : null}
        {/* a deleted or unreadable record still shows what the item points to */}
        <Text size="small" className="min-w-0 flex-1 break-words">
          {chosen.data?.name ?? target}
        </Text>
        {disabled ? null : (
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={() => onPick({ id: "", name: "" })}
          >
            {m.change()}
          </Button>
        )}
      </div>
    )
  }
  return (
    <RecordSearch
      id={id}
      kind={type}
      search={(text) => searchRecords(type, text)}
      placeholder={SEARCH[type]}
      disabled={disabled}
      aria-invalid={invalid}
      onPick={onPick}
    />
  )
}
